import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createSessionRuntime } from '../src/app/session-runtime';
import { createSentenceSession } from '../src/features/sentences/practice-session';
import { createLivePlayback } from '../src/voice/live';
import { createRealtimeVoiceAdapter } from '../src/voice/realtime';
import { sentenceContext } from './helpers/assessment-fixtures';

const started = { type: 'session.started', session: { id: 'live_fixture', model: 'gpt-live-1.2' } };
const drain = () => new Promise<void>(resolve => setImmediate(resolve));

/** Separate mock transports let the assessment stream beat the WebRTC data channel. */
async function connecting(t: TestContext) {
  const context = sentenceContext();
  assert.equal(context.mode, 'sentence');
  const { sessionId, sentence } = context;
  const channel = { readyState: 'open', onopen() {}, onclose() {}, onmessage(_event: { data: string }) {}, send() {}, close() {} };
  let open!: () => void;
  const opened = new Promise<void>(resolve => { open = resolve; });
  let enqueue!: (event: object) => void;
  const submitted: string[] = [];
  const microphone = Object.assign(new EventTarget(), { enabled: true, stop() {} });
  const voice = createRealtimeVoiceAdapter({ dependencies: {
    getUserMedia: async () => ({ getTracks: () => [microphone], getAudioTracks: () => [microphone] }) as unknown as MediaStream,
    createAudio: () => ({ pause() {} } as HTMLAudioElement),
    createPeer: () => ({
      close() {}, addTrack() {}, createDataChannel: () => channel, createOffer: () => ({ sdp: 'v=0' }),
      async setLocalDescription() {}, async setRemoteDescription() { channel.onopen(); open(); },
    }) as unknown as RTCPeerConnection,
    fetch: async (url, init) => {
      if (String(url).endsWith('/events')) return new Response(new ReadableStream({ start(controller) {
        enqueue = event => controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n'));
        init!.signal!.addEventListener('abort', () => controller.close(), { once: true });
      } }));
      if (String(url).endsWith('/assessment')) {
        submitted.push(JSON.parse(String(init?.body)).message.itemId);
        return Response.json({ accepted: true }, { status: 202 });
      }
      if (String(url).endsWith('/end')) return Response.json({ ended: true });
      return Response.json({ sdp: 'v=0', releaseToken: 'x'.repeat(32), maxDurationSeconds: 30, provider: 'live' });
    },
  } });
  const runtime = createSessionRuntime(voice, sessionId);
  const session = createSentenceSession({ voice: runtime.voice, sessionId, claimUtterance: runtime.claimUtterance,
    difficulty: sentence.difficulty, sentences: [sentence], onComplete() {} });
  t.after(() => { session.dispose(); runtime.stop(); });
  const ready = runtime.start();
  await opened;
  async function speech(item_id: string) {
    for (const phase of ['speech_started', 'speech_stopped', 'committed']) {
      enqueue({ type: 'input_audio_buffer.' + phase, item_id });
    }
    enqueue({ type: 'conversation.item.input_audio_transcription.completed', item_id, transcript: 'We have lived here since 2020.' });
    await drain();
  }
  return { runtime, session, submitted, ready, speech, enqueue, close: () => channel.onclose(),
    start: () => channel.onmessage({ data: JSON.stringify(started) }) };
}

test('a complete utterance before Live readiness reaches the mounted lesson exactly once, in order', async t => {
  const f = await connecting(t);
  await f.speech('early');
  assert.equal(f.runtime.getSnapshot().state, 'connecting');
  assert.deepEqual(f.submitted, []);
  f.start(); await f.ready; await drain();
  assert.deepEqual(f.submitted, ['early']);
  const view = f.session.getSnapshot();
  assert.equal(view.lastResponse, 'We have lived here since 2020.');
  assert.equal(view.assessment.evidence.translation?.status, 'processing');
  assert.equal(view.assessment.interaction.learnerSpeaking, false);
  assert.equal(f.runtime.getSnapshot().transcribing, false);
});

test('a closing Live channel cannot replay pending speech after the start event', async t => {
  const f = await connecting(t);
  await f.speech('pending');
  const rejected = assert.rejects(f.ready);
  f.start(); f.close();
  await rejected; await drain();
  assert.equal(f.runtime.getSnapshot().state, 'error');
  assert.equal(f.runtime.getSnapshot().hadConnectedCall, false);
  assert.deepEqual(f.submitted, []);
});

test('early speech cannot move to another exercise while the handshake is pending', async t => {
  const f = await connecting(t);
  await f.speech('previous');
  assert.ok(f.session.skip());
  f.start(); await f.ready; await drain();
  assert.equal(f.session.getSnapshot().lastResponse, '');
  assert.deepEqual(f.submitted, []);
  await f.speech('fresh');
  assert.deepEqual(f.submitted, ['fresh']);
});

test('ending a connecting call discards the queued turn even if Live starts late', async t => {
  const f = await connecting(t);
  await f.speech('abandoned');
  const cancelled = assert.rejects(f.ready);
  f.runtime.stop(); f.start();
  await cancelled; await drain();
  assert.equal(f.runtime.getSnapshot().state, 'offline');
  assert.deepEqual(f.submitted, []);
});

test('an excessive pre-ready backlog fails closed without submitting audio', async t => {
  const f = await connecting(t);
  const rejected = assert.rejects(f.ready);
  for (let n = 0; n < 65; n++) f.enqueue({ type: 'input_audio_buffer.speech_started', item_id: 'item_' + n });
  await rejected;
  assert.equal(f.runtime.getSnapshot().state, 'error');
  assert.deepEqual(f.submitted, []);
});

function playback(t: TestContext) {
  const lines: string[] = [];
  const finished: boolean[] = [];
  const live = createLivePlayback({ peer: {} as RTCPeerConnection, send() {}, started() {}, failed: assert.fail, interrupted: assert.fail });
  t.after(() => live.dispose());
  live.receive(JSON.stringify(started));
  let time = 0;
  live.playback.prepare!('exercise', {
    hear() {}, allow: text => !text.includes('<'),
    started: text => lines.push(text), update() {}, ended: ok => finished.push(ok),
  });
  return { lines, finished, live,
    delta: (delta: string, side = 'output') => live.receive(JSON.stringify({
      type: 'session.' + side + '_transcript.delta', delta, start_ms: time, end_ms: time += 100,
    })) };
}

test('no opening line, and trailing learner punctuation cannot split the first reply', t => {
  const p = playback(t);
  p.delta('Hola');
  p.delta(' ', 'input');
  p.delta('¿Empezamos?');
  assert.deepEqual(p.lines, []);
  p.delta('¿Cómo', 'input');
  p.delta('Fijate');
  p.delta('?', 'input');
  p.delta(' en eso.');
  assert.deepEqual(p.lines, ['Fijate']);
  assert.deepEqual(p.finished, []);
  p.delta('<say>');
  assert.deepEqual(p.finished, [false]);
  p.delta('more');
  assert.equal(p.lines.length, 1);
});

test('only the requested line can open typed playback, and interruption invalidates it', t => {
  const p = playback(t);
  p.live.playback.speak('Una pista.', false, () => p.lines.push('typed'), assert.fail);
  p.delta('Other');
  p.delta('¿Una pista?', 'input');
  assert.deepEqual(p.lines, []);
  p.delta('Una');
  assert.deepEqual(p.lines, ['typed']);
  p.live.playback.interrupt();
  p.delta(' pista.');
  assert.deepEqual(p.lines, ['typed']);
});

test('mic peaks cannot clip a Live reply and a fresh learner turn needs no second stop instruction', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 0, ended = 0, reads = 0;
  const signals: string[] = [], commands: object[] = [];
  const peer = {
    async getStats() {
      reads++;
      return new Map([
        ['audio', { kind: 'audio', type: 'inbound-rtp', totalAudioEnergy: reads * 0.02 }],
        ['mic', { kind: 'audio', type: 'media-source', timestamp: time, audioLevel: reads >= 3 ? 0.2 : 0 }],
      ]);
    },
  } as unknown as RTCPeerConnection;
  const live = createLivePlayback({ peer, send: command => commands.push(command), started() {},
    failed: assert.fail, interrupted: assert.fail, observePlayback: () => value => { signals.push(value); } });
  t.after(() => live.dispose());
  live.receive(JSON.stringify(started));
  live.playback.prepare!('exercise', {
    hear() {}, allow: () => true, started() {}, update() {},
    ended: complete => { assert.equal(complete, false); ended++; },
  });
  live.receive(JSON.stringify({ type: 'session.input_transcript.delta', delta: 'Cómo', start_ms: 0, end_ms: 100 }));
  live.receive(JSON.stringify({ type: 'session.output_transcript.delta', delta: 'Probá', start_ms: 200, end_ms: 300 }));
  for (const ms of [50, 50, 50, 50, 50]) { time += ms; t.mock.timers.tick(ms); await drain(); }
  assert.equal(ended, 0, 'A loud mic is not proof of a new learner turn');
  live.receive(JSON.stringify({ type: 'session.input_transcript.delta', delta: 'Pará', start_ms: 900, end_ms: 1000 }));
  assert.equal(ended, 1);
  t.mock.timers.tick(1000); await drain();
  assert.equal(reads, 5, 'Sampling stops with the previous line');
  assert.deepEqual(signals, ['signal', 'signal', 'signal', 'signal', 'new-input']);
  assert.doesNotMatch(JSON.stringify(commands), /instructions.append/);
});

test('only sustained mic activity and a fresh VAD onset can interrupt Live ahead of its captions', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let timestamp = 0, enabled = true, level = 0.2, ended = 0;
  const peer = { async getStats() {
    return new Map([[0, { kind: 'audio', type: 'media-source', timestamp, audioLevel: level }]]);
  } } as unknown as RTCPeerConnection;
  const stops: string[] = [];
  const live = createLivePlayback({ peer, send() {}, started() {}, failed: assert.fail, interrupted: assert.fail,
    microphoneEnabled: () => enabled, observePlayback: () => reason => { stops.push(reason); } });
  t.after(() => live.dispose());
  live.receive(JSON.stringify(started));
  live.playback.prepare!('exercise', {
    hear() {}, allow: () => true, started() {}, update() {},
    ended(complete) { assert.equal(complete, false); ended++; },
  });
  async function samples(count: number, step = 50) {
    for (let i = 0; i < count; i++) {
      timestamp += step;
      t.mock.timers.tick(50);
      await drain();
    }
  }
  live.receive(JSON.stringify({ type: 'session.input_transcript.delta', delta: 'Una pista', start_ms: 0, end_ms: 100 }));
  live.receive(JSON.stringify({ type: 'session.output_transcript.delta', delta: 'Mirá', start_ms: 200, end_ms: 300 }));
  await samples(9);
  assert.equal(ended, 0, 'Sustained background noise alone cannot cut speech');
  level = 0;
  await samples(5);
  live.playback.learnerSpeech!(true);
  level = 0.2;
  await samples(4);
  await samples(5, 0);
  level = 0.05;
  await samples(4);
  assert.equal(ended, 0, 'A short burst with a detector onset and cached samples is not a turn');
  enabled = false;
  await samples(3);
  enabled = true;
  level = 0.2;
  await samples(3);
  await samples(1, 200);
  await samples(6);
  assert.equal(ended, 0, 'Peaks cannot span mute or a sampling stall');
  await samples(1);
  assert.equal(ended, 1);
  assert.deepEqual(stops, ['speech']);
});

test('local barge-in for a directed line requires two fresh nearby microphone samples and respects mute and teardown', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const samples = [10, 10, 300, 330, 355, 390, 430];
  let interrupted = 0, reads = 0, muted = false;
  const peer = {
    async getStats() {
      const timestamp = samples[reads++];
      return new Map([[0, { kind: 'audio', type: 'media-source', timestamp, audioLevel: 0.1 }]]);
    },
  } as unknown as RTCPeerConnection;
  const live = createLivePlayback({ peer, send() {}, started() {}, failed: assert.fail,
    microphoneEnabled: () => !muted, interrupted() { interrupted++; live.playback.interrupt(); } });
  t.after(() => live.dispose());
  live.receive(JSON.stringify(started));
  live.playback.speak('Una pista.', false, () => {}, () => {});
  live.receive(JSON.stringify({ type: 'session.output_transcript.delta', delta: 'Una', start_ms: 10, end_ms: 20 }));
  async function sample(ms: number) { t.mock.timers.tick(ms); await drain(); }
  await sample(100);
  await sample(30);
  await sample(30);
  assert.equal(interrupted, 0, 'Cached or widely separated readings do not interrupt');
  muted = true;
  await sample(30);
  await sample(50);
  muted = false;
  await sample(50);
  assert.equal(interrupted, 0);
  await sample(30);
  assert.equal(interrupted, 1);
  await sample(1000);
  assert.equal(reads, 7, 'The monitor stops polling with the line');
});
