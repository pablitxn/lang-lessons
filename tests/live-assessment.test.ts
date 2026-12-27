import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { ServerResponse } from 'node:http';
import test, { type TestContext } from 'node:test';
import { createLiveAssessment } from '../server/live-assessment';
import { lessonRequest } from '../server/lesson-request';
import { oralAssessment } from '../server/oral-assessment';
import { SENTENCES, VERBS } from '../src/content';
import type { ExerciseContext } from '../src/contracts';
import { createRealtimeProtocol } from '../src/voice/protocol';
import { FakeClock } from './helpers/assessment-fixtures';

class FixtureSocket extends EventEmitter {
  bufferedAmount = 0;
  terminated = 0;
  frames: string[] = [];
  send(raw: string) { this.frames.push(raw); }
  terminate() { this.terminated++; this.emit('close'); }
  receive(event: object) { this.emit('message', Buffer.from(JSON.stringify(event))); }
}
class FixtureResponse extends EventEmitter {
  writableEnded = false;
  status = 0;
  flushed = false;
  blocked = false;
  headers: Record<string, string> = {};
  body = '';
  writeHead(status: number, headers: Record<string, string>) { this.status = status; this.headers = headers; }
  flushHeaders() { this.flushed = true; }
  write(chunk: string) { this.body += chunk; return !this.blocked; }
  end(chunk = '') { this.body += chunk; this.writableEnded = true; }
  events() { return this.body.split('\n').filter(Boolean).map(line => JSON.parse(line) as unknown); }
}
const config = { apiKey: 'fixture-key', callId: 'live_fixture', model: 'gpt-realtime-2.1', maxDurationSeconds: 600 };
function setup(t: TestContext) {
  const live = new FixtureSocket(), assessor = new FixtureSocket();
  const urls: string[] = [], observed: unknown[] = [];
  const bridge = createLiveAssessment({ ...config, observe: raw => observed.push(raw) }, (url, opts) => {
    urls.push(url);
    assert.equal(opts.headers?.Authorization, 'Bearer fixture-key');
    assert.equal(opts.followRedirects, false);
    return url.includes('/attach') ? live : assessor;
  });
  t.after(() => bridge.stop());
  function subscribe() {
    const response = new FixtureResponse();
    bridge.subscribe(response as unknown as ServerResponse);
    return response;
  }
  function start() {
    live.emit('open'); assessor.emit('open');
    assessor.receive({ type: 'session.updated' });
  }
  function speech(item_id = 'audio_1', transcript = 'Speech fixture') {
    assessor.receive({ type: 'input_audio_buffer.speech_started', item_id });
    assessor.receive({ type: 'input_audio_buffer.speech_stopped', item_id });
    assessor.receive({ type: 'conversation.item.input_audio_transcription.completed', item_id, transcript });
  }
  return { live, assessor, bridge, urls, observed, subscribe, start, speech };
}

/** Use the actual Live client and authored curriculum for the compact wire format. */
function command(kind: 'verb' | 'translation' | 'question' | 'conversation' = 'verb', sequence = 0) {
  const identity = { sessionId: 's1', exerciseId: 'e1', generation: 1 };
  const context: ExerciseContext = kind === 'verb'
    ? { ...identity, mode: 'verb-visible', verb: VERBS[0]! }
    : { ...identity, mode: 'sentence', sentence: SENTENCES[0]!, stage: 'translation' };
  const frames: object[] = [];
  const protocol = createRealtimeProtocol({ sessionId: context.sessionId, clock: new FakeClock(),
    playback: { speak() {}, interrupt() {} },
    lesson: { sequence, acceptedTranslation: null }, emit() {}, send: frame => frames.push(frame), setAudioAllowed() {} });
  protocol.setContext(context);
  if (kind === 'question') {
    protocol.askQuestion({ ...context, requestId: 'q', text: 'Can you help me?' });
  } else {
    protocol.receive(JSON.stringify({ type: 'input_audio_buffer.speech_started', item_id: 'audio_1' }));
    protocol.receive(JSON.stringify({ type: 'input_audio_buffer.committed', item_id: 'audio_1' }));
    protocol.submit({ ...context, kind: 'utterance', text: 'Speech fixture', inputId: 'input', utteranceId: 'audio_1',
      attempts: kind === 'conversation' ? [] : [{ ...context, revision: 1, attemptId: 'a',
        obligation: kind === 'verb' ? 'sentence:base' : 'translation' }] });
  }
  protocol.dispose();
  return JSON.parse(JSON.stringify(frames[0])) as Record<string, unknown> & { requestId: string };
}

test('one Live attachment mirrors only valid caller PCM after assessor configuration', t => {
  const { live, assessor, urls, observed, subscribe, bridge } = setup(t);
  assert.deepEqual(urls, ['wss://api.openai.com/v1/live/sessions/live_fixture/attach',
    'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1']);
  const stream = subscribe();
  assert.equal(stream.status, 200); assert.ok(stream.flushed);
  assert.match(stream.headers['Content-Type']!, /ndjson/);
  assert.equal(stream.headers['X-Accel-Buffering'], 'no');
  assert.equal(subscribe().status, 409);
  live.emit('open');
  live.receive({ type: 'session.input_audio.append', audio: 'AQIDBA==' });
  live.receive({ type: 'session.output_audio.delta', delta: 'BQYHCA==' });
  live.receive({ type: 'session.started' });
  assert.equal(observed.length, 1);
  const question = command('question');
  assert.ok(bridge.send(question));
  assert.deepEqual(assessor.frames, []);
  assessor.emit('open');
  assert.equal(assessor.frames.length, 1);
  const update = JSON.parse(assessor.frames[0]!);
  assert.equal(update.type, 'session.update');
  assert.deepEqual(update.session.audio.input.format, { type: 'audio/pcm', rate: 24000 });
  assert.equal(update.session.audio.input.transcription.model, 'gpt-4o-mini-transcribe');
  assert.equal(update.session.audio.input.turn_detection.create_response, false);
  assert.equal(update.session.audio.input.turn_detection.interrupt_response, false);
  assessor.receive({ type: 'session.updated' });
  assert.deepEqual(assessor.frames.slice(1).map(frame => JSON.parse(frame)), [
    { type: 'input_audio_buffer.append', audio: 'AQIDBA==' }, lessonRequest(question)!.command,
  ]);
  assert.deepEqual(live.frames, []);
  assert.equal(stream.body, '');
  stream.emit('close'); bridge.stop();
  assert.equal(live.terminated, 1); assert.equal(assessor.terminated, 1);
  assert.equal(subscribe().status, 503);
  assert.equal(bridge.send(question), false);
});

for (const kind of ['verb', 'translation', 'conversation'] as const) {
  test(`only owned, transcribed audio can back a single ${kind} request`, t => {
    const { bridge, start, speech, subscribe } = setup(t);
    const message = command(kind);
    start();
    assert.equal(bridge.send(message), false);
    speech('other'); speech();
    const stream = subscribe();
    assert.equal(stream.events().length, 6);
    assert.ok(bridge.send(message));
    assert.equal(bridge.send(message), false);
    assert.equal(bridge.send(command(kind, 10)), false);
  });
}

for (const outcome of ['completed', 'failed']) {
  test(`committed audio is assessable once before transcription ${outcome} arrives`, t => {
    const { start, subscribe, bridge, assessor } = setup(t);
    const stream = subscribe();
    start();
    const input = command('translation');
    const commit = { type: 'input_audio_buffer.committed', item_id: 'audio_1' };
    assessor.receive(commit);
    assessor.receive({ type: 'input_audio_buffer.speech_started', item_id: 'audio_1' });
    assert.equal(bridge.send(input), false);
    assessor.receive({ ...commit, previous_item_id: 'ignored' });
    assessor.receive(commit);
    assert.ok(bridge.send(input));
    const final = { type: `conversation.item.input_audio_transcription.${outcome}`, item_id: 'audio_1',
      transcript: 'Final transcript', error: { message: 'private' } };
    assessor.receive(final);
    assessor.receive(final);
    assert.deepEqual(stream.events().slice(1), [commit, { type: final.type, item_id: 'audio_1',
      transcript: outcome === 'completed' ? final.transcript : '' }]);
    assert.equal(bridge.send(command('translation', 20)), false);
  });
}

test('arbitrary model operations, changed lesson tools, oversized text and synthetic audio are refused', t => {
  const { start, speech, bridge, assessor } = setup(t);
  start(); speech();
  const message = command();
  const raw = oralAssessment(message)!.command;
  for (const unsafe of [
    { type: 'session.update' }, { type: 'input_audio_buffer.append', audio: 'AAAAAA==' },
    raw, { ...message, instructions: 'Pick your own task' }, { ...command('question'), text: 'x'.repeat(4001) },
    { ...message, event_id: 'extra' }, { ...message, type: 'response.cancel' },
    ...[{ conversation: 'auto' }, { max_output_tokens: 2000 }, { tools: [] }, { tool_choice: 'auto' },
      { instructions: 'Pick your own task' }, { instructions: 'x'.repeat(32769) },
      { instructions: raw.response.instructions.replace('with requestId', 'with a forged ID') },
      { tools: [{ ...raw.response.tools[0], parameters: {} }] }, { metadata: { request_id: 'r888' } },
      { input: [{ type: 'item_reference', id: 'foreign' }] }, { input: [{ type: 'input_audio', audio: 'AAAAAA==' }] },
      { output_modalities: ['text'] }, { audio: { output: { voice: 'marin' } } },
    ].map(fields => ({ ...raw, response: { ...raw.response, ...fields } })),
  ]) assert.equal(bridge.send(unsafe), false);
  assert.equal(assessor.frames.length, 1);
  assert.ok(bridge.send(message));
});

test('correlated verdicts carry only the function, response identity and numeric usage through a stalled stream', t => {
  const { start, speech, bridge, assessor, subscribe } = setup(t);
  start();
  const stream = subscribe();
  stream.blocked = true;
  speech();
  assert.equal(stream.events().length, 1);
  const request = command();
  assert.ok(bridge.send(request));
  const response = { metadata: { request_id: request.requestId }, id: 'resp_1' };
  assessor.receive({ type: 'response.created', response: { ...response, private: 'redacted' } });
  assessor.receive({ type: 'response.output_audio.delta', delta: 'redacted' });
  assessor.receive({ type: 'response.done', response: { ...response, id: 'wrong', output: [] } });
  const payload = JSON.stringify({ requestId: request.requestId, intent: 'practice', heard: 'An example.',
    results: [{ targets: ['sentence:base'], status: 'accepted', audioClear: true }], coachText: '' });
  const result = { type: 'function_call', name: 'report_lesson_result', arguments: payload };
  const expected = { ...result, arguments: JSON.stringify(oralAssessment(request)!.decode(payload)) };
  const verdict = { type: 'response.done', response: { ...response, status: 'completed',
    output: [{ type: 'message', role: 'assistant', content: [{ type: 'text', text: 'redacted' }] }, result],
    usage: { input_token_details: { audio_tokens: 11, private: 'redacted' }, private: 'redacted' } } };
  assessor.receive(verdict); assessor.receive(verdict);
  stream.blocked = false; stream.emit('drain');
  assert.doesNotMatch(stream.body, /redacted|fixture-key|live_fixture/);
  assert.deepEqual(stream.events().slice(3), [
    { type: 'response.created', response },
    { type: 'response.done', response: { ...response, status: 'completed', output: [expected],
      usage: { input_token_details: { audio_tokens: 11 }, output_token_details: {} } } },
  ]);
});

test('a cancel targets one known response and a correlated cancellation race leaves the stream open', t => {
  const { start, bridge, assessor, subscribe } = setup(t);
  const stream = subscribe();
  start();
  const message = command('question');
  assert.ok(bridge.send(message));
  const cancel = { type: 'response.cancel', response_id: 'resp_1', event_id: 'c88' };
  assert.equal(bridge.send(cancel), false);
  assessor.receive({ type: 'response.created', response: { id: 'resp_1', metadata: { request_id: message.requestId } } });
  assert.ok(bridge.send(cancel)); assert.ok(bridge.send(cancel));
  assert.equal(assessor.frames.length, 3);
  assessor.receive({ type: 'error', error: { code: 'response_cancel_not_active', event_id: 'c88' } });
  assert.equal(stream.writableEnded, false);
  assessor.receive({ type: 'error', error: { code: 'response_cancel_not_active', event_id: 'c999', message: 'redacted' } });
  assert.equal(stream.writableEnded, true);
  assert.deepEqual(stream.events().at(-1), { type: 'error' });
});

test('corrupt reflected audio and excessive startup backlog close both sockets', t => {
  for (const audio of ['INVALID', 'AQ==', 'AAAA'.repeat(50000)]) {
    const { live, assessor } = setup(t);
    for (let i = 0; i < 3; i++) live.receive({ type: 'session.input_audio.append', audio });
    assert.equal(assessor.terminated, 1); assert.equal(live.terminated, 1);
    assert.deepEqual(assessor.frames, []);
  }
});

test('setup and response deadlines, keepalive and the session cap do not reconnect', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const waiting = setup(t), active = setup(t), unanswered = setup(t);
  const stream = active.subscribe();
  active.start(); unanswered.subscribe(); unanswered.start();
  assert.ok(unanswered.bridge.send(command('question')));
  t.mock.timers.tick(15000);
  assert.equal(waiting.live.terminated, 1);
  assert.equal(stream.body, '\n');
  t.mock.timers.tick(5000);
  assert.equal(unanswered.assessor.terminated, 1);
  t.mock.timers.tick(580000);
  assert.equal(active.assessor.terminated, 1);
  assert.equal(stream.writableEnded, true);
  assert.equal(active.urls.length, 2);
});

test('only the matching audio item can flag a contradictory explanation before the verdict', t => {
  const { start, speech, bridge, assessor, subscribe } = setup(t);
  start();
  const stream = subscribe();
  const job = { type: 'lesson.request', kind: 'assessment', requestId: 'r13', itemId: 'audio_1', mode: 'sentence',
    stage: 'explanation', lessonId: 'sentence-ps-bread', targets: ['tense'], acceptedTranslation: 'He buys bread every morning.' };
  assessor.receive({ type: 'input_audio_buffer.speech_started', item_id: job.itemId });
  assessor.receive({ type: 'input_audio_buffer.committed', item_id: job.itemId });
  assert.equal(bridge.send(job), true);
  assessor.receive({ type: 'conversation.item.input_audio_transcription.completed', item_id: job.itemId,
    transcript: 'I used the simple past because it was yesterday.' });
  speech('audio_2', 'Usé el presente simple.');
  const verdict = { requestId: job.requestId, heard: 'Usé el presente simple.', intent: 'practice', coachText: '',
    results: [{ targets: job.targets, status: 'accepted', audioClear: true }] };
  assessor.receive({ type: 'response.done', response: {
    id: 'resp_1', metadata: { request_id: job.requestId }, status: 'completed', usage: { input_token_details: { audio_tokens: 11 } },
    output: [{ type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify(verdict) }],
  } });
  const final = stream.events().at(-1) as { response: { output: { arguments: string }[] } };
  const result = JSON.parse(final.response.output[0]!.arguments);
  assert.deepEqual(result.results, ['tense']);
  assert.match(result.coachText, /aclarar/);
});

function explanations(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { start, subscribe, bridge, assessor, live } = setup(t);
  const stream = subscribe();
  start();
  const heard = 'Usé el presente simple con la tercera persona porque es una rutina.';
  const targets = ['tense', 'structure', 'meaning-fit'];
  function begin(n: number) {
    const itemId = 'audio_' + n;
    assessor.receive({ type: 'input_audio_buffer.speech_started', item_id: itemId });
    assessor.receive({ type: 'input_audio_buffer.committed', item_id: itemId });
    return bridge.send({ type: 'lesson.request', kind: 'assessment', requestId: 'r' + n, itemId, mode: 'sentence',
      stage: 'explanation', lessonId: 'sentence-ps-bread', targets, acceptedTranslation: 'He buys bread every morning.' });
  }
  function transcript(n: number, text: string | null = heard) {
    assessor.receive({ type: 'conversation.item.input_audio_transcription.' + (text === null ? 'failed' : 'completed'),
      item_id: 'audio_' + n, transcript: text });
  }
  function verdict(n: number, { id = 'resp_' + n, intent = 'practice', status = 'accepted',
    keys = targets, audioClear = true, tokens = 11 } = {}) {
    const requestId = 'r' + n;
    const payload = { requestId, heard, intent, coachText: '', results: [{ targets: keys, status, audioClear }] };
    assessor.receive({ type: 'response.done', response: {
      id, metadata: { request_id: requestId }, status: 'completed', usage: { input_token_details: { audio_tokens: tokens } },
      output: [{ type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify(payload) }],
    } });
  }
  function done() {
    return stream.events().filter(e => typeof e === 'object' && e && 'type' in e && e.type === 'response.done')
      .map(e => (e as { response: { id: string; status: string; output: { arguments: string }[] } }).response);
  }
  const results = (n: number) => JSON.parse(done().find(r => r.id === 'resp_' + n)!.output[0]!.arguments).results;
  return { bridge, stream, assessor, live, begin, transcript, verdict, done, results, targets };
}

for (const order of ['transcript first', 'verdict first']) {
  test(`independent explanation checks give identical credit with ${order}`, t => {
    const f = explanations(t);
    for (const [index, text] of ['Usé el pasado simple.', 'Presente simple.', '¿Por qué termina en ese?'].entries()) {
      const n = index + 1;
      assert.ok(f.begin(n));
      if (order === 'transcript first') f.transcript(n, text);
      f.verdict(n);
      if (order === 'verdict first') {
        assert.equal(f.done().length, index);
        f.transcript(n, text);
      }
      assert.equal(f.done().length, n);
      if (index === 1) {
        const [tense, ...rest] = f.results(n);
        assert.equal(tense.obligation, 'tense'); assert.equal(tense.status, 'accepted');
        assert.deepEqual(rest, ['structure', 'meaning-fit']);
      } else assert.deepEqual(f.results(n), f.targets);
    }
  });
}

test('only the matching transcript releases a pending positive explanation, including partial credit', t => {
  const f = explanations(t);
  assert.ok(f.begin(1)); assert.ok(f.begin(2));
  f.verdict(1, { keys: ['structure'] });
  f.verdict(1); f.verdict(1, { id: 'forged' });
  f.verdict(2, { id: 'resp_1' }); f.verdict(2);
  f.transcript(2, 'I used the simple past.');
  assert.deepEqual(f.done().map(r => r.id), ['resp_2']);
  assert.deepEqual(f.results(2), f.targets);
  t.mock.timers.tick(649);
  f.transcript(1);
  f.transcript(1, 'Usé el pasado simple.');
  f.verdict(1);
  t.mock.timers.tick(20000);
  assert.deepEqual(f.done().map(r => r.id), ['resp_2', 'resp_1']);
  assert.equal(f.results(1)[0].obligation, 'structure');
  assert.equal(f.results(1)[0].status, 'accepted');
  assert.equal(f.stream.writableEnded, false);
  assert.equal(f.assessor.frames.length, 3);
});

test('failed, empty and missing independent transcripts cannot release unverified credit or revive a timed-out turn', t => {
  const f = explanations(t);
  for (const n of [1, 2, 3]) assert.ok(f.begin(n));
  f.transcript(1, null); f.verdict(1);
  f.verdict(2); f.transcript(2, '  ');
  f.verdict(3);
  t.mock.timers.tick(649);
  assert.equal(f.done().length, 2);
  t.mock.timers.tick(1);
  assert.equal(f.done().length, 3);
  for (const n of [1, 2, 3]) {
    f.transcript(n); f.verdict(n);
    assert.deepEqual(f.results(n), f.targets);
  }
  assert.equal(f.done().length, 3);
});

test('a late callback cannot extend the observation window or the original assessment deadline', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const f = explanations(t);
  assert.ok(f.begin(1)); f.verdict(1);
  now += 651;
  // An overloaded event loop may deliver a socket message before its overdue timeout.
  f.transcript(1);
  assert.deepEqual(f.results(1), f.targets);
  assert.ok(f.begin(2));
  now += 19900; t.mock.timers.tick(19900);
  f.verdict(2);
  t.mock.timers.tick(100);
  assert.deepEqual(f.results(2), f.targets);
  assert.equal(f.stream.writableEnded, false);
});

test('questions, commands and explanations without positive evidence do not wait for ASR', t => {
  const f = explanations(t);
  const cases = [{ intent: 'question' }, { intent: 'stop' }, { status: 'incorrect' }, { status: 'uncertain' },
    { audioClear: false }, { tokens: 0 }];
  for (const [index, options] of cases.entries()) {
    const n = index + 1;
    assert.ok(f.begin(n));
    f.verdict(n, options);
    assert.equal(f.done().length, n);
  }
  assert.deepEqual(f.results(1), []);
  assert.deepEqual(f.results(6), f.targets);
});

test('held explanations use existing pending capacity and cancellation never calls the provider twice', t => {
  const f = explanations(t);
  for (let n = 1; n <= 8; n++) { assert.ok(f.begin(n)); f.verdict(n); }
  assert.equal(f.begin(9), false);
  const cancel = { type: 'response.cancel', response_id: 'resp_1', event_id: 'c1' };
  assert.ok(f.bridge.send(cancel)); assert.ok(f.bridge.send(cancel));
  assert.equal(f.assessor.frames.length, 9);
  f.transcript(1);
  assert.equal(f.done()[0]!.status, 'cancelled');
  assert.deepEqual(f.done()[0]!.output, []);
  assert.ok(f.begin(10)); f.verdict(10);
  f.stream.emit('close');
  f.transcript(10); t.mock.timers.tick(30000);
  assert.equal(f.done().length, 1);
  assert.equal(f.live.terminated, 1); assert.equal(f.assessor.terminated, 1);
});

test('compact practice uses an owned item once and expands only the matching acoustic result', t => {
  const { start, speech, bridge, assessor, subscribe } = setup(t);
  start();
  const stream = subscribe();
  const job = { type: 'lesson.assess', requestId: 'r13', itemId: 'audio_1', mode: 'verb-visible',
    lessonId: 'buy', targets: ['pronunciation:base', 'pronunciation:past', 'meaning'] };
  assert.equal(bridge.send(job), false);
  speech();
  assert.equal(bridge.send({ ...job, instructions: 'untrusted' }), false);
  assert.equal(bridge.send({ ...job, itemId: 'not_owned' }), false);
  assert.equal(bridge.send(job), true);
  assert.equal(bridge.send({ ...job, requestId: 'r14' }), false);
  const { response } = JSON.parse(assessor.frames.at(-1)!);
  assert.deepEqual(response.input, [{ type: 'item_reference', id: job.itemId }]);
  assert.match(response.instructions, /isolated forms/);
  const verdict = { requestId: job.requestId, heard: 'buy, bought', intent: 'practice', coachText: '¡Bien!',
    results: [{ targets: job.targets.slice(0, 2), status: 'accepted', audioClear: true }] };
  const done = { type: 'response.done', response: {
    id: 'resp_1', metadata: response.metadata, status: 'completed', usage: { input_token_details: { audio_tokens: 11 } },
    output: [{ type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify(verdict) }],
  } };
  assessor.receive(done);
  assessor.receive(done);
  const answers = stream.events().filter(e => typeof e === 'object' && e && 'type' in e && e.type === 'response.done') as {
    response: { output: { arguments: string }[]; usage: { input_token_details: { audio_tokens: number } } };
  }[];
  assert.equal(answers.length, 1);
  assert.equal(answers[0]!.response.usage.input_token_details.audio_tokens, 11);
  const expanded = JSON.parse(answers[0]!.response.output[0]!.arguments);
  assert.deepEqual(expanded.results, job.targets.slice(0, 2).map(obligation => ({
    obligation, status: 'accepted', audioClear: true, feedback: '¡Bien!',
  })));
});
