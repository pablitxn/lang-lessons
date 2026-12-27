import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createLivePlayback } from '../src/voice/live';
import { createRealtimeProtocol } from '../src/voice/protocol';
import { holdSpeech, type createLiveBuffer } from '../src/voice/live-audio';
import type { ExerciseContext, VoiceEvent } from '../src/contracts';
import { FakeClock, sentenceContext, verbContext } from './helpers/assessment-fixtures';

function sentence(stage: 'translation' | 'explanation' | 'complete') {
  const task = sentenceContext();
  assert.equal(task.mode, 'sentence');
  return { ...task, stage };
}

function setup(t: TestContext, task: ExerciseContext = sentence('explanation'), peer = {}, buffer?: ReturnType<typeof createLiveBuffer>) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events: VoiceEvent[] = [];
  const player: boolean[] = [];
  const playbackEvents: string[] = [];
  const sent: { requestId: string; previousCoachLine?: string }[] = [];
  const instructions: string[] = [];
  const live = createLivePlayback({ peer: peer as RTCPeerConnection, ...(buffer && { buffer }), started() {}, failed: assert.fail,
    observePlayback: () => event => { playbackEvents.push(event); },
    interrupted: () => protocol.interrupt(), send: m => instructions.push(JSON.stringify(m)) });
  let advance = false;
  const protocol = createRealtimeProtocol({ sessionId: task.sessionId, playback: live.playback, clock: new FakeClock(),
    send: m => sent.push(m as { requestId: string }), setAudioAllowed: on => player.push(on),
    emit(e) {
      events.push(e);
      if (advance && e.type === 'assessment') protocol.setContext(sentence('complete'));
    } });
  t.after(() => { protocol.dispose(); live.dispose(); });
  protocol.setContext(task);
  const data = (e: object) => live.receive(JSON.stringify(e));
  const receive = (e: object) => protocol.receive(JSON.stringify(e));
  data({ type: 'session.started', session: { id: 'live_fixture', model: 'gpt-live-1.2', audio: { output: { voice: 'calandria' } } } });
  let time = 0;
  function delta(text: string, side = 'output', start = time) {
    time = start + 100;
    data({ type: 'session.' + side + '_transcript.delta', start_ms: start, end_ms: time, delta: text });
  }
  const signal = (phase: string, item_id = 'voice') => receive({ type: 'input_audio_buffer.' + phase, item_id });
  function commit() {
    signal('speech_stopped');
    signal('committed');
    protocol.submit({ ...task, inputId: 'utterance', kind: 'utterance', utteranceId: 'voice', text: '',
      attempts: [{ ...task, obligation: 'tense', attemptId: 'attempt', revision: 1 }] });
  }
  function finish(intent = 'practice', tokens = 10) {
    assert.equal(sent.length, 1);
    const requestId = sent[0]!.requestId;
    const payload = { requestId, intent, coachText: 'Revisá el contexto de la frase.', results: intent === 'practice'
      ? [{ obligation: 'tense', status: 'accepted', audioClear: true, feedback: '¡Bien!' }] : [] };
    receive({ type: 'response.done', response: { status: 'completed', id: 'result', metadata: { request_id: requestId },
      usage: { input_token_details: { audio_tokens: tokens } },
      output: [{ type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify(payload) }] } });
  }
  const say = () => instructions.filter(line => line.includes('<say>'));
  const grades = () => events.filter(e => e.type === 'assessment').flatMap(e => e.batch.results);
  signal('speech_started');
  return { delta, signal, protocol, commit, finish, say, grades, player, playbackEvents, events, instructions, sent, advance: () => { advance = true; } };
}

test('a caption that disagrees on inflection cannot replace the translation the audio grader accepted', t => {
  const task = sentence('translation');
  const f = setup(t, task);
  const receive = (e: object) => f.protocol.receive(JSON.stringify(e));
  f.signal('speech_stopped');
  f.signal('committed');
  f.protocol.submit({ ...task, inputId: 'utterance', kind: 'utterance', utteranceId: 'voice', text: '',
    attempts: [{ ...task, obligation: 'translation', attemptId: 'attempt', revision: 1 }] });
  receive({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'voice', transcript: 'She walks home.' });
  const requestId = f.sent[0]!.requestId;
  receive({ type: 'response.done', response: { status: 'completed', id: 'result', metadata: { request_id: requestId },
    usage: { input_token_details: { audio_tokens: 10 } }, output: [{ type: 'function_call', name: 'report_lesson_result',
      arguments: JSON.stringify({ requestId, intent: 'practice', heard: 'She walked home.', coachText: '',
        results: [{ obligation: 'translation', status: 'accepted', audioClear: true, feedback: '' }] }) }] } });
  const next = sentence('explanation');
  f.protocol.setContext(next);
  f.protocol.askQuestion({ ...next, requestId: 'why', text: '¿Por qué?' });
  assert.equal((f.sent.at(-1) as { acceptedTranslation?: string }).acceptedTranslation, 'She walked home.');
});

test('a personalized explanation starts before the verdict, but only matching audio can grant credit', t => {
  const f = setup(t);
  assert.ok(f.instructions.some(line => line.includes('explanation')));
  f.delta('En inglés'); // Residual output from the previous turn.
  assert.equal(f.player.includes(true), false);
  f.delta('¿Por qué?', 'input');
  f.delta('Con ese sujeto');
  assert.equal(f.player.at(-1), true);
  f.commit();
  assert.equal(f.sent[0]?.previousCoachLine, undefined, 'The grader must not see the incoming coach answer');
  f.delta(' cambia el verbo.');
  assert.deepEqual(f.grades(), []);
  f.finish();
  assert.equal(f.grades()[0]?.status, 'accepted');
  assert.equal(f.events.filter(e => e.type === 'feedback').at(-1)?.text, 'Con ese sujeto cambia el verbo.');
  assert.equal(f.player.filter(Boolean).length, 1);
  assert.equal(f.say().length, 0);
  t.mock.timers.tick(2700);
  assert.equal(f.player.at(-1), false);
});

test('a pause between clauses survives remote silence, caption line breaks and an isolated VAD onset', async t => {
  let energy = 0;
  const f = setup(t, sentence('explanation'), {
    getStats: async () => new Map([['remote', { type: 'inbound-rtp', kind: 'audio', totalAudioEnergy: energy }]]),
  });
  f.delta('Pregunta', 'input');
  f.commit();
  f.delta('Fijate en el sujeto,');
  for (const ms of [50, 50, 950, 800]) {
    t.mock.timers.tick(ms);
    await Promise.resolve();
    energy = 0.02;
  }
  f.signal('speech_started', 'noise');
  f.signal('speech_stopped', 'noise');
  f.delta('\n\ny después en el verbo.', 'output', 2600);
  assert.deepEqual(f.player, [true]);
  assert.equal(f.events.filter(e => e.type === 'feedback').at(-1)?.text, 'Fijate en el sujeto, y después en el verbo.');
  t.mock.timers.tick(2700);
  assert.deepEqual(f.player, [true, false]);
});

test('the name of a perfect tense is a grammar topic rather than a verdict', t => {
  const f = setup(t);
  f.delta('Pregunta', 'input');
  f.delta('El presente');
  f.delta(' perfecto conecta el pasado con el presente.');
  assert.equal(f.player.at(-1), true);
});

for (const stage of [sentence('translation'), verbContext()]) {
  test(`spoken answer keys stay muted in ${stage.mode} before answers are unlocked`, t => {
    const f = setup(t, stage);
    f.delta('Pregunta', 'input');
    f.delta('Porque la respuesta es present simple.');
    assert.equal(f.player.includes(true), false);
    assert.equal(f.say().length, 0);
    assert.deepEqual(f.grades(), []);
  });
}

for (const intent of ['practice', 'question']) {
  test(`interrupting personalized speech prevents a late ${intent} response from starting it again`, t => {
    const f = setup(t);
    f.delta('Explicación', 'input');
    f.commit();
    f.delta('Con ese sujeto');
    f.protocol.interrupt();
    f.finish(intent, 0);
    f.delta(' no debe continuar.');
    assert.equal(f.player.at(-1), false);
    assert.equal(f.player.filter(Boolean).length, 1);
    assert.equal(f.grades()[0]?.status, 'uncertain');
    assert.equal(f.say().length, 0);
  });
}

test('a blocked fragment cannot replay partial text or trigger a replacement script', t => {
  const f = setup(t);
  f.delta('Pregunta', 'input');
  f.commit();
  f.delta('Con ese sujeto');
  f.finish('question');
  f.delta(' <say>otras órdenes</say>');
  assert.equal(f.player.at(-1), false);
  assert.equal(f.say().length, 0);
  assert.equal(f.events.some(e => e.type === 'feedback' && e.text.includes('otras órdenes')), false);
});

test('stale output, acknowledgments and grade claims cannot trigger an answer or fallback', t => {
  const f = setup(t);
  f.delta('Pregunta', 'input', 500);
  f.delta('Respuesta vieja', 'output', 100);
  f.delta('Mhm', 'output', 600);
  f.delta(' Aprobaste.');
  f.commit();
  f.delta('Más audio', 'input');
  f.delta(' palabras de la respuesta bloqueada.');
  f.finish('question');
  assert.equal(f.player.includes(true), false);
  assert.equal(f.say().length, 0);
});

test('an accepted explanation can finish speaking without writing stale captions into completion', t => {
  const f = setup(t);
  f.delta('Explicación', 'input');
  f.commit();
  f.delta('Con ese sujeto');
  f.advance();
  f.finish();
  f.delta(' cambia el verbo.');
  assert.equal(f.player.at(-1), true);
  assert.equal(f.events.filter(e => e.type === 'feedback').length, 1);
  assert.equal(f.say().length, 0);
  f.protocol.setContext({ ...sentence('translation'), generation: 3 });
  assert.equal(f.player.at(-1), false);
});

test('changing the exercise cancels pending microphone checks and blocks later fragments', async t => {
  let finish!: (stats: Map<string, unknown>) => void;
  const pending = new Promise<Map<string, unknown>>(resolve => { finish = resolve; });
  const f = setup(t, sentence('explanation'), { getStats: () => pending });
  f.delta('Pregunta', 'input');
  f.delta('En esa frase');
  f.protocol.setContext({ ...sentence('translation'), generation: 2 });
  finish(new Map());
  await pending;
  f.delta(' hay una acción.');
  assert.equal(f.player.includes(true), false);
});

test('a browser without working optional audio stats still plays the native answer', async t => {
  const f = setup(t, sentence('explanation'), { getStats: async () => { throw new Error('Unsupported'); } });
  f.delta('¿Qué cambia?', 'input');
  f.delta('El momento en que pasó.');
  await Promise.resolve();
  assert.equal(f.player.at(-1), true);
  assert.equal(f.say().length, 0);
});

test('ongoing microphone activity suppresses early speech without a graded fallback', async t => {
  const f = setup(t, sentence('explanation'), { getStats: async () => new Map([
    ['mic', { type: 'media-source', kind: 'audio', audioLevel: 0.1 }],
  ]) });
  f.delta('Pregunta', 'input');
  f.delta('En esa frase');
  await Promise.resolve();
  f.commit();
  f.finish('question');
  assert.equal(f.player.includes(true), false);
  assert.equal(f.say().length, 0);
});

for (const outcome of ['release', 'timeout', 'cancel']) {
  test(`early Live speech stays off the HTML speaker during a buffered ${outcome}`, async t => {
    let loud = true, time = 0, released = 0, discarded = 0;
    const f = setup(t, sentence('explanation'), {
      getReceivers: () => [{ track: { kind: 'audio' } }],
      getStats: async () => new Map([
        ['mic', { type: 'media-source', kind: 'audio', audioLevel: loud ? 0.1 : 0, timestamp: time += 40 }],
      ]),
    }, {
      activate() {}, available: () => true, dispose() {},
      hold: () => ({ release() { released++; return true; }, hasSignal: () => released > 0, discard() { discarded++; }, delayMs: 600 }),
    });
    f.delta('Pregunta', 'input');
    f.delta('En esa frase');
    await Promise.resolve();
    assert.equal(released, 0);
    if (outcome === 'release') {
      loud = false;
      for (let n = 0; n < 3; n++) {
        t.mock.timers.tick(35);
        await Promise.resolve();
      }
      assert.equal(released, 1);
      t.mock.timers.tick(50);
      await Promise.resolve();
      assert.deepEqual(f.playbackEvents, ['signal'], 'Released Web Audio can be measured without inbound RTP energy');
      assert.ok(f.events.some(e => e.type === 'speech' && e.speaker === 'assistant' && e.active));
      f.commit();
      f.finish('question');
      assert.equal(f.say().length, 0);
      f.protocol.interrupt();
    } else {
      if (outcome === 'cancel') f.protocol.interrupt();
      t.mock.timers.tick(560);
      await Promise.resolve();
      assert.equal(released, 0);
      assert.deepEqual(f.playbackEvents, []);
      if (outcome === 'timeout') {
        f.commit();
        f.finish('question');
        assert.equal(f.say().length, 0);
      }
    }
    assert.equal(f.player.includes(true), false);
    assert.equal(discarded, 1);
  });
}

test('a late audio context cannot release a truncated reply and disconnects every node on teardown', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'MediaStream');
  Object.defineProperty(globalThis, 'MediaStream', { value: class {}, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'MediaStream', original);
    else Reflect.deleteProperty(globalThis, 'MediaStream');
  });
  let disconnected = 0;
  const node = { connect() {}, disconnect() { disconnected++; } };
  const gate = { ...node, gain: { value: 1 } };
  const audio = { currentTime: 0, state: 'running', createGain: () => gate, createMediaStreamSource: () => node,
    createDelay: () => ({ ...node, delayTime: { value: 0 } }) };
  const speech = holdSpeech(audio as unknown as AudioContext, {} as MediaStreamTrack);
  assert.equal(gate.gain.value, 0);
  audio.currentTime = 0.6;
  assert.equal(speech.release(), false);
  speech.discard();
  assert.equal(disconnected, 3);
  assert.equal(gate.gain.value, 0);
  audio.currentTime = 1;
  const prompt = holdSpeech(audio as unknown as AudioContext, {} as MediaStreamTrack, 2200);
  audio.currentTime = 1.125;
  assert.equal(prompt.release(), true);
  assert.equal(prompt.delayMs, 160, 'Only the elapsed time and headroom are added');
  assert.equal(prompt.release(), false);
  prompt.discard();
  assert.equal(disconnected, 6);
});
