import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createTutorCues, tutorLines } from '../src/voice/tutor-cues';
import { createLivePlayback } from '../src/voice/live';
import { createRealtimeProtocol } from '../src/voice/protocol';
import { verbContext } from './helpers/assessment-fixtures';
import type { VoiceEvent } from '../src/contracts';

const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const mockSession = (voice = 'calandria') => JSON.stringify({
  type: 'session.started', session: { id: 'live_fixture', model: 'gpt-live-1.1', audio: { output: { voice } } },
});

function setup(t: TestContext, voice?: string) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const commands: object[] = [];
  const starts: string[] = [];
  const stops: string[] = [];
  const requests: string[] = [];
  const pending: (() => void)[] = [];
  let block = false;
  let error = false;
  let closed = 0;
  let latest!: { onended: (() => void) | null; connect(): void; disconnect(): void; start(): void; stop(): void };
  const cues = createTutorCues(async (url, opts) => {
    requests.push(String(url));
    if (block) await new Promise<void>(resolve => pending.push(resolve));
    if (error) return new Response(null, { status: 404 });
    assert.equal(opts?.mode, 'same-origin');
    assert.equal(opts?.cache, 'force-cache');
    const data = readFileSync('public' + url);
    assert.equal(opts?.integrity, 'sha256-' + createHash('sha256').update(data).digest('base64'));
    return new Response(data);
  }, () => ({
    state: 'running', close: async () => { closed++; },
    decodeAudioData: async () => ({ duration: 3 }),
    createBufferSource() {
      const current = requests.at(-1)!;
      return latest = { onended: null, connect() {}, disconnect() {},
        start() { starts.push(current); }, stop() { stops.push(current); } };
    },
  } as unknown as AudioContext));
  const live = createLivePlayback({ peer: {} as RTCPeerConnection, cues, send: m => commands.push(m),
    started() {}, failed: assert.fail, interrupted: assert.fail });
  t.after(() => live.dispose());
  const receive = (event: unknown) => live.receive(JSON.stringify(event));
  live.receive(mockSession(voice));
  return { live, commands, requests, starts, stops, receive, closed: () => closed, finish: () => latest.onended?.(),
    block() { block = true; }, resume() { block = false; pending.splice(0).forEach(resolve => resolve()); }, reject() { error = true; } };
}

test('each reviewed fixed line has a matching digest, plays on demand and is reusable in the call', async t => {
  const f = setup(t);
  const started: unknown[] = [];
  let ended = 0;
  assert.equal(f.requests.length, 0);
  for (const [id, text] of Object.entries(tutorLines)) {
    for (let i = 0; i < 2; i++) {
      f.live.playback.speak(text, false, source => started.push(source), () => ended++);
      await flush();
      assert.equal(f.starts.at(-1), '/tutor-cues/' + id + '.m4a');
      assert.equal(started.at(-1), 'local');
      f.finish();
    }
  }
  assert.equal(ended, Object.keys(tutorLines).length * 2);
  assert.equal(f.requests.length, Object.keys(tutorLines).length);
  assert.doesNotMatch(JSON.stringify(f.commands), /instructions.append/);
  f.live.dispose();
  assert.equal(f.closed(), 1);
});

for (const reason of ['missing', 'slow', 'changed voice', 'personalized', 'slower repeat'] as const) {
  test(`native Live renders a single reply when the fixed cue is unavailable: ${reason}`, async t => {
    const f = setup(t, reason === 'changed voice' ? 'other' : 'calandria');
    if (reason === 'slow') f.block();
    if (reason === 'missing') f.reject();
    const text = reason === 'personalized' ? 'Probá otra frase.' : tutorLines.clarify;
    let played = 0;
    f.live.playback.speak(text, reason === 'slower repeat', () => played++, () => {});
    await flush();
    if (reason === 'slow') { t.mock.timers.tick(280); f.resume(); await flush(); }
    assert.equal(f.commands.length, 1);
    assert.match(JSON.stringify(f.commands), /instructions.append.*<say>/);
    assert.equal(f.starts.length, 0);
    assert.equal(f.requests.length, reason === 'missing' || reason === 'slow' ? 1 : 0);
    assert.equal(played, 0);
    f.receive({ type: 'session.output_transcript.delta', delta: text, start_ms: 0, end_ms: 500 });
    assert.equal(played, 1);
  });
}

test('an aborted or superseded download can never speak over a new turn', async t => {
  const f = setup(t);
  f.block();
  f.live.playback.speak(tutorLines.clarify, false, assert.fail, assert.fail);
  f.live.playback.interrupt();
  f.resume();
  await flush(); t.mock.timers.tick(1000);
  assert.deepEqual(f.starts, []);
  assert.deepEqual(f.commands, []);
});

for (const outcome of ['accepted', 'incorrect', 'mixed', 'no audio', 'unclear'] as const) {
  test(`only validated uniform pronunciation results can select a fixed next step: ${outcome}`, async t => {
    const f = setup(t);
    const context = verbContext();
    const sent: object[] = [];
    const events: VoiceEvent[] = [];
    const gate: boolean[] = [];
    const protocol = createRealtimeProtocol({ sessionId: context.sessionId, playback: f.live.playback, send: event => sent.push(event),
      setAudioAllowed: allow => gate.push(allow), emit: event => events.push(event) });
    t.after(() => protocol.dispose());
    protocol.setContext(context);
    const receive = (event: object) => protocol.receive(JSON.stringify({ item_id: 'audio', ...event }));
    for (const phase of ['speech_started', 'speech_stopped', 'committed']) receive({ type: 'input_audio_buffer.' + phase });
    const targets = ['pronunciation:base', 'pronunciation:past', 'pronunciation:participle', 'sentence:base'] as const;
    protocol.submit({ ...context, inputId: 'practice', text: '', utteranceId: 'audio', kind: 'utterance',
      attempts: targets.map(obligation => ({ ...context, attemptId: obligation, revision: 1, obligation })) });
    const { requestId } = sent[0] as { requestId: string };
    assert.deepEqual(f.starts, []);
    receive({ type: 'response.done', response: {
      id: 'answer', status: 'completed', metadata: { request_id: requestId }, output: [
        { type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({ requestId, intent: 'practice',
          results: targets.slice(0, 3).map((obligation, index) => ({ obligation, audioClear: outcome !== 'unclear',
            status: outcome === 'incorrect' || outcome === 'mixed' && index === 1 ? 'incorrect' : 'accepted', feedback: 'Feedback.' })),
          coachText: 'Probá otra frase.', heard: 'test',
        }) },
      ], usage: { input_token_details: { audio_tokens: outcome === 'no audio' ? 0 : 20 } },
    } });
    await flush();
    if (outcome === 'mixed' || outcome === 'no audio') {
      assert.deepEqual(f.requests, []);
      assert.match(JSON.stringify(f.commands), /instructions.append/);
      return;
    }
    const cue = outcome === 'accepted' ? 'verb-sentence' : outcome === 'incorrect' ? 'verb-first-form' : 'clarify';
    assert.deepEqual(f.starts, ['/tutor-cues/' + cue + '.m4a']);
    f.receive({ type: 'session.output_transcript.delta', delta: tutorLines[cue], start_ms: 0, end_ms: 200 });
    assert.ok(!gate.includes(true), 'The WebRTC player stays muted throughout local playback');
    assert.ok(events.some(e => e.type === 'speech' && e.speaker === 'assistant' && e.active));
    receive({ type: 'input_audio_buffer.speech_started', item_id: 'next' });
    assert.deepEqual(f.stops, f.starts);
    assert.ok(events.some(e => e.type === 'speech' && e.speaker === 'assistant' && !e.active));
    assert.equal(events.at(-1)?.type, 'speech');
    assert.doesNotMatch(JSON.stringify(f.commands), /instructions.append/);
  });
}

test('Data Saver keeps uncached lines on Live and downloads no additional audio', t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { connection: { saveData: true } } });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else Reflect.deleteProperty(globalThis, 'navigator');
  });
  const f = setup(t);
  f.live.playback.speak(tutorLines['explain-translation'], false, assert.fail, assert.fail);
  assert.deepEqual(f.requests, []);
  assert.match(JSON.stringify(f.commands), /instructions.append.*<say>/);
});

test('disconnecting during a local prompt stops the source, cancels playback timers and silences late events', async t => {
  const f = setup(t);
  f.live.playback.speak(tutorLines['hint-context'], false, source => assert.equal(source, 'local'), assert.fail);
  await flush();
  assert.equal(f.starts.length, 1);
  f.live.dispose();
  f.finish();
  t.mock.timers.tick(15000);
  assert.deepEqual(f.stops, f.starts);
  assert.equal(f.closed(), 1);
});
