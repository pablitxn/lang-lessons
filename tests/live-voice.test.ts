import test from 'node:test';
import assert from 'node:assert/strict';
import { createLivePlayback, connectAssessment } from '../src/voice/live';
import { createRealtimeVoiceAdapter } from '../src/voice/realtime';
import { createRealtimeProtocol } from '../src/voice/protocol';
import { verbContext } from './helpers/assessment-fixtures';
import type { VoiceEvent } from '../src/contracts';

const start = { type: 'session.started', session: { id: 'live_fixture', model: 'gpt-live-1.2' } };
const delta = (text: string, ms: number) => ({
  type: 'session.output_transcript.delta', delta: text, start_ms: ms, end_ms: ms + 100,
});

test('Live blocks unattempted forms, checks typed scripts and never uses captions as evidence', () => {
  const events: VoiceEvent[] = [];
  const commands: object[] = [];
  const instructions: object[] = [];
  const allowed: boolean[] = [];
  const live = createLivePlayback({
    peer: {} as RTCPeerConnection, send(message) { instructions.push(message); },
    started() {}, failed: assert.fail, interrupted: () => protocol.interrupt(),
  });
  const context = verbContext();
  const protocol = createRealtimeProtocol({
    sessionId: context.sessionId, emit: event => events.push(event), send: message => commands.push(message),
    setAudioAllowed: value => allowed.push(value), playback: live.playback,
  });
  const receive = (event: unknown) => live.receive(JSON.stringify(event));
  protocol.setContext(context);
  receive(start);
  receive({ ...delta('I need help', 0), type: 'session.input_transcript.delta' });
  receive(delta('bought', 100));
  assert.equal(events.length, 0);
  protocol.askQuestion({ ...context, requestId: 'question', text: 'Can I try again?' });
  const { requestId } = commands[0] as { requestId: string };
  assert.equal((commands[0] as { type: string }).type, 'lesson.request');
  const text = '¡Claro! Probá de nuevo.';
  protocol.receive(JSON.stringify({ type: 'response.done', response: {
    id: 'answer', status: 'completed', metadata: { request_id: requestId }, output: [
      { type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({ requestId, text }) },
    ],
  } }));
  assert.equal(commands.length, 1, 'No speech generation on the assessment socket');
  assert.match(JSON.stringify(instructions), /session.instructions.append.*<say>¡Claro! Probá de nuevo.<\/say>/);
  receive({ type: 'session.instructions.appended', client_event_id: 'line_1' });
  receive(delta('bought', 200));
  receive(delta('Claro', 100));
  assert.ok(!allowed.includes(true));
  receive(delta('¡Claro!', 300));
  assert.equal(allowed.at(-1), true);
  receive(delta(' Probá', 400));
  receive(delta(' otra frase', 500));
  assert.equal(allowed.at(-1), false, 'Unexpected additional words close the gate');
  assert.ok(events.some(e => e.type === 'intent' && e.intent === 'question-resolved'));
  receive(delta(' de nuevo.', 600));
  assert.equal(allowed.at(-1), false);
  assert.ok(!events.some(e => e.type === 'assessment' || e.type === 'transcript'));
  live.dispose(); protocol.dispose();
});

test('a Live input stream decodes split UTF-8, skips heartbeats and fails closed at a premature EOF', async () => {
  const encoder = new TextEncoder();
  const raw = JSON.stringify({ type: 'test', value: '¿Cómo?' });
  const frames = encoder.encode('\n' + raw + '\n' + raw + '\n');
  const received: string[] = [];
  const posted: unknown[] = [];
  let finish!: () => void;
  const end = new Promise<void>(resolve => { finish = resolve; });
  const signal = new AbortController().signal;
  const send = connectAssessment({ endpoint: '/session', signal, releaseToken: 'owned', receive: line => received.push(line),
    failed: finish, fetch: async (url, init) => {
      assert.equal(init?.credentials, 'same-origin');
      posted.push([url, JSON.parse(String(init?.body))]);
      if (url === '/session/assessment') return Response.json({ accepted: true }, { status: 202 });
      return new Response(new ReadableStream({ start(controller) {
        const split = frames.indexOf(0xc2) + 1;
        controller.enqueue(frames.slice(0, split)); controller.enqueue(frames.slice(split)); controller.close();
      } }));
    } });
  send({ type: 'test' });
  await end;
  assert.deepEqual(received, [raw, raw]);
  assert.deepEqual(posted, [['/session/events', { releaseToken: 'owned' }],
    ['/session/assessment', { releaseToken: 'owned', message: { type: 'test' } }]]);
});

test('Live readiness requires session.started, disconnect aborts the assessment feed and releases the mic once', async () => {
  const events: VoiceEvent[] = [];
  const channel = { readyState: 'open', onopen: () => {}, onmessage: (_: { data: string }) => {}, close() {} };
  let opened!: () => void;
  const open = new Promise<void>(resolve => { opened = resolve; });
  const peer = { createDataChannel: () => channel, addTrack() {}, close() {}, createOffer: () => ({ sdp: 'v=0' }),
    setLocalDescription() {}, setRemoteDescription() { channel.onopen(); opened(); } };
  let stops = 0, releases = 0, aborted = false;
  const track = Object.assign(new EventTarget(), { stop() { stops++; }, enabled: true });
  const adapter = createRealtimeVoiceAdapter({ dependencies: {
    getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }) as unknown as MediaStream,
    createPeer: () => peer as unknown as RTCPeerConnection, createAudio: () => ({ pause() {} } as HTMLAudioElement),
    fetch: async (url, init) => {
      if (String(url).endsWith('/events')) return new Response(new ReadableStream({ start(controller) {
        init!.signal!.addEventListener('abort', () => { aborted = true; controller.close(); });
      } }));
      if (String(url).endsWith('/end')) { releases++; return Response.json({ ended: true }); }
      return Response.json({ sdp: 'v=0', releaseToken: 'x'.repeat(32), maxDurationSeconds: 30, provider: 'live' });
    },
  } });
  adapter.subscribe(e => events.push(e));
  const pending = adapter.connect({ sessionId: 'call', signal: new AbortController().signal });
  await open;
  assert.ok(!events.some(e => e.type === 'state' && e.state === 'ready'));
  channel.onmessage({ data: JSON.stringify(start) });
  await pending;
  assert.ok(events.some(e => e.type === 'state' && e.state === 'ready'));
  adapter.setMuted(true); assert.equal(track.enabled, false);
  adapter.disconnect(); adapter.disconnect();
  channel.onmessage({ data: JSON.stringify({ type: 'session.closed' }) });
  assert.equal(stops, 1); assert.equal(releases, 1); assert.ok(aborted);
  assert.ok(!events.some(e => e.type === 'error'));
});

for (const outcome of ['matching', 'diverge-first', 'verdict-first', 'interrupted', 'invalid-verdict'] as const) {
  test(`native hint and acoustic verdict share one turn: ${outcome}`, () => {
    const events: VoiceEvent[] = [];
    const commands: object[] = [];
    const instructions: object[] = [];
    let muted = true;
    const live = createLivePlayback({
      peer: {} as RTCPeerConnection, send(message) { instructions.push(message); },
      started() {}, failed: assert.fail, interrupted: () => protocol.interrupt(),
    });
    const context = verbContext();
    const protocol = createRealtimeProtocol({
      sessionId: context.sessionId, emit: event => events.push(event), send: message => commands.push(message),
      setAudioAllowed: value => { muted = !value; }, playback: live.playback,
    });
    const receive = (event: unknown) => live.receive(JSON.stringify(event));
    const signal = (event: object) => protocol.receive(JSON.stringify({ item_id: 'audio', ...event }));
    protocol.setContext(context);
    receive(start);
    const hint = 'Mirá lo que pasa con la bolsa.';
    receive({ ...delta('¿Una pista?', 0), type: 'session.input_transcript.delta' });
    signal({ type: 'input_audio_buffer.speech_started' });
    receive(delta(hint.slice(0, 7), 100));
    assert.equal(muted, false, 'A verified native line may start before the assessment VAD stops');
    signal({ type: 'input_audio_buffer.speech_stopped' });
    signal({ type: 'input_audio_buffer.committed' });
    signal({ type: 'input_audio_buffer.committed' });
    assert.equal(events.filter(e => e.type === 'audio-committed').length, 1);
    protocol.submit({ ...context, inputId: 'oral', text: '', utteranceId: 'audio', kind: 'utterance', attempts: [] });
    assert.equal(commands.length, 1);
    const { requestId } = commands[0] as { requestId: string };
    signal({ type: 'conversation.item.input_audio_transcription.completed', transcript: 'Can I have a hint?' });
    if (outcome === 'diverge-first') receive(delta(' <say>', 200));
    if (outcome === 'interrupted') protocol.interrupt();
    if (outcome === 'matching' || outcome === 'invalid-verdict') receive(delta(hint.slice(7), 200));
    signal({ type: 'response.done', response: {
      id: 'answer', status: 'completed', metadata: { request_id: requestId }, output: [
        { type: 'function_call', name: 'report_lesson_result',
          arguments: outcome === 'invalid-verdict' ? '{broken' : JSON.stringify({ requestId, results: [], intent: 'question', coachText: hint }) },
      ],
    } });
    if (outcome === 'verdict-first') receive(delta(' <say>', 200));
    if (outcome === 'invalid-verdict') assert.equal(muted, false);
    const lines = instructions.filter(event => JSON.stringify(event).includes('<say>'));
    assert.equal(lines.length, 0);
    if (outcome === 'diverge-first' || outcome === 'verdict-first' || outcome === 'interrupted') {
      assert.equal(muted, true);
      receive(delta(hint, 300));
      assert.equal(muted, true);
    } else assert.equal(muted, false);
    assert.equal(events.filter(e => e.type === 'assessment').length, 1);
    assert.ok(!events.some(e => e.type === 'error'));
    live.dispose(); protocol.dispose();
  });
}

for (const variant of ['partial', 'duplicate', 'foreign', 'unclear', 'no audio tokens'] as const) {
  test(`committed pronunciation lists credit only explicit acoustic verdicts: ${variant}`, () => {
    const context = verbContext();
    const events: VoiceEvent[] = [];
    const commands: object[] = [];
    const protocol = createRealtimeProtocol({
      sessionId: context.sessionId, emit: event => events.push(event), send: message => commands.push(message),
      setAudioAllowed() {}, playback: { speak() {}, interrupt() {} },
    });
    try {
      protocol.setContext(context);
      for (const type of ['speech_started', 'speech_stopped', 'committed']) {
        protocol.receive(JSON.stringify({ type: 'input_audio_buffer.' + type, item_id: 'sound' }));
      }
      const targets = ['pronunciation:base', 'pronunciation:past', 'meaning', 'sentence:base'] as const;
      const attempts = targets.map(obligation => ({ ...context, attemptId: obligation, revision: 1, obligation }));
      protocol.submit({ ...context, inputId: 'practice', text: '', utteranceId: 'sound', kind: 'utterance', attempts });
      const { requestId } = commands[0] as { requestId: string };
      assert.deepEqual(commands[0], { type: 'lesson.assess', itemId: 'sound', mode: context.mode, requestId, lessonId: 'buy', targets });
      const result = { obligation: variant === 'foreign' ? 'spelling:base' : targets[0],
        status: 'accepted', audioClear: variant !== 'unclear', feedback: '¡Bien!' };
      protocol.receive(JSON.stringify({ type: 'response.done', response: {
        id: 'answer', status: 'completed', metadata: { request_id: requestId }, output: [
          { type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({
            requestId, results: variant === 'duplicate' ? [result, result] : [result],
            intent: 'practice', coachText: 'Seguimos.', heard: 'buy',
          }) },
        ], usage: { input_token_details: { audio_tokens: variant === 'no audio tokens' ? 0 : 20 } },
      } }));
      const verdict = events.find(event => event.type === 'assessment');
      assert.ok(verdict?.type === 'assessment');
      assert.deepEqual(verdict.batch.results.map(result => result.status), [
        variant === 'partial' ? 'accepted' : 'uncertain', 'uncertain', 'uncertain', 'uncertain',
      ]);
    } finally { protocol.dispose(); }
  });
}
