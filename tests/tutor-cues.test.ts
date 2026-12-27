import test from 'node:test';
import assert from 'node:assert/strict';
import { createLivePlayback } from '../src/voice/live';
import { createRealtimeProtocol } from '../src/voice/protocol';
import { verbContext } from './helpers/assessment-fixtures';
import type { VoiceEvent } from '../src/contracts';

const start = { type: 'session.started', session: { id: 'live_fixture', model: 'gpt-live-1.2', audio: { output: { voice: 'calandria' } } } };

test('a provider response advertising a different tutor voice cannot start playback', () => {
  let failures = 0;
  const live = createLivePlayback({ peer: {} as RTCPeerConnection, voice: 'compas', started: assert.fail,
    failed: () => { failures++; }, interrupted: assert.fail, send: () => assert.fail() });
  live.receive(JSON.stringify(start));
  assert.equal(failures, 1);
  live.dispose();
});

test('only GPT-Live 1.2 can open a call, even when the previous model has the same voice', () => {
  for (const model of ['gpt-live-1.1', 'gpt-live-1.2-other', '', null]) {
    let failures = 0;
    const live = createLivePlayback({ peer: {} as RTCPeerConnection, started: assert.fail,
      failed: () => { failures++; }, interrupted: assert.fail, send() { assert.fail(); } });
    live.receive(JSON.stringify({ ...start, session: { ...start.session, model } }));
    assert.equal(failures, 1);
    live.dispose();
  }
});

test('each request for a previously recorded line and its slow repeat goes to Live', () => {
  const commands: object[] = [];
  const live = createLivePlayback({ peer: {} as RTCPeerConnection, started() {},
    failed: assert.fail, interrupted: assert.fail, send: message => commands.push(message) });
  live.receive(JSON.stringify(start));
  const text = '¿Podés repetirlo un poquito más claro?';
  for (const slower of [false, true]) {
    live.playback.speak(text, slower, () => assert.fail('Unexpected playback'), assert.fail);
    live.playback.interrupt();
  }
  assert.equal(commands.length, 4);
  assert.match(JSON.stringify(commands[0]), /instructions.append.*<say>¿Podés/);
  assert.match(JSON.stringify(commands[2]), /instructions.append.*slowly.*<say>¿Podés/);
  live.receive(JSON.stringify({ type: 'session.output_transcript.delta', delta: text, start_ms: 0, end_ms: 200 }));
  live.dispose();
});

for (const outcome of ['accepted', 'incorrect', 'mixed', 'no audio', 'unclear'] as const) {
  test(`pronunciation evidence cannot dictate or replace the Live response: ${outcome}`, t => {
    const context = verbContext();
    const sent: object[] = [];
    const events: VoiceEvent[] = [];
    const gate: boolean[] = [];
    const commands: object[] = [];
    const live = createLivePlayback({ peer: {} as RTCPeerConnection, started() {},
      failed: assert.fail, interrupted: assert.fail, send: message => commands.push(message) });
    t.after(() => live.dispose());
    live.receive(JSON.stringify(start));
    const protocol = createRealtimeProtocol({ sessionId: context.sessionId, playback: live.playback, send: event => sent.push(event),
      setAudioAllowed: allow => gate.push(allow), emit: event => events.push(event) });
    t.after(() => protocol.dispose());
    protocol.setContext(context);
    const receive = (event: object) => protocol.receive(JSON.stringify({ item_id: 'audio', ...event }));
    receive({ type: 'input_audio_buffer.speech_started' });
    live.receive(JSON.stringify({ type: 'session.input_transcript.delta', delta: 'Can I try?', start_ms: 0, end_ms: 100 }));
    for (const phase of ['speech_stopped', 'committed']) receive({ type: 'input_audio_buffer.' + phase });
    const targets = ['pronunciation:base', 'pronunciation:past', 'pronunciation:participle', 'sentence:base'] as const;
    protocol.submit({ ...context, inputId: 'practice', text: '', utteranceId: 'audio', kind: 'utterance',
      attempts: targets.map(obligation => ({ ...context, attemptId: obligation, revision: 1, obligation })) });
    const { requestId } = sent[0] as { requestId: string };
    receive({ type: 'response.done', response: {
      id: 'answer', status: 'completed', metadata: { request_id: requestId }, output: [
        { type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({ requestId, intent: 'practice',
          results: targets.slice(0, 3).map((obligation, index) => ({ obligation, audioClear: outcome !== 'unclear',
            status: outcome === 'incorrect' || outcome === 'mixed' && index === 1 ? 'incorrect' : 'accepted', feedback: 'Feedback.' })),
          coachText: 'Probá otra frase.', heard: 'test',
        }) },
      ], usage: { input_token_details: { audio_tokens: outcome === 'no audio' ? 0 : 20 } },
    } });
    assert.doesNotMatch(JSON.stringify(commands), /<say>/);
    const grade = events.find(e => e.type === 'assessment');
    assert.ok(grade);
    const status = grade.batch.results.slice(0, 3).map(result => result.status);
    if (outcome === 'accepted') assert.deepEqual(status, ['accepted', 'accepted', 'accepted']);
    if (outcome === 'incorrect') assert.deepEqual(status, ['incorrect', 'incorrect', 'incorrect']);
    if (outcome === 'unclear' || outcome === 'no audio') assert.ok(status.every(value => value === 'uncertain'));
    if (outcome === 'mixed') assert.deepEqual(status, ['accepted', 'incorrect', 'accepted']);
    assert.ok(!gate.includes(true));
    live.receive(JSON.stringify({ type: 'session.output_transcript.delta', delta: 'Dale, probá con la bolsa.', start_ms: 120, end_ms: 220 }));
    assert.equal(gate.at(-1), true);
    assert.ok(events.some(e => e.type === 'speech' && e.speaker === 'assistant' && e.active));
    receive({ type: 'input_audio_buffer.speech_started', item_id: 'next' });
    assert.equal(gate.at(-1), true, 'An assessor onset alone cannot stop native speech');
    live.receive(JSON.stringify({ type: 'session.input_transcript.delta', delta: 'Esperá', start_ms: 900, end_ms: 1100 }));
    assert.equal(gate.at(-1), false);
    assert.ok(events.some(e => e.type === 'speech' && e.speaker === 'assistant' && !e.active));
    assert.doesNotMatch(JSON.stringify(commands), /<say>/);
  });
}
