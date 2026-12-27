import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createLivePlayback } from '../src/voice/live';
import { createRealtimeProtocol } from '../src/voice/protocol';
import { FRENCH_SENTENCES } from '../src/content/sentences-fr';
import { ALL_VERBS } from '../src/content';
import type { ExerciseContext, VoiceEvent } from '../src/contracts';
import { sentenceContext, verbContext } from './helpers/assessment-fixtures';

function fixture(t: TestContext, context: ExerciseContext, available = true) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const commands: string[] = [], events: VoiceEvent[] = [], speaker: boolean[] = [];
  const observed: unknown[] = [];
  const gates: [string, boolean, number | undefined][] = [];
  const playbackEvents: string[] = [];
  let releases = 0, drops = 0, ms = 0, requestId = '';
  const player = createLivePlayback({
    peer: { getReceivers: () => [{ track: { kind: 'audio' } }] } as unknown as RTCPeerConnection,
    started() {}, failed: assert.fail, interrupted: () => protocol.interrupt(),
    observePlayback(path, buffered, holdMs) {
      gates.push([path, buffered, holdMs]);
      return event => { playbackEvents.push(event); };
    },
    send(message) { if ('content' in message) commands.push(String(message.content)); },
    buffer: {
      available: () => available,
      hold: () => ({ delayMs: 200, release() { releases++; return true; }, discard() { drops++; } }),
      dispose() {},
    },
  });
  const protocol = createRealtimeProtocol({
    observeEvent: event => { if (event.type === 'response.done') observed.push(event.response); },
    sessionId: context.sessionId, playback: player.playback, setAudioAllowed: value => speaker.push(value),
    send(message) { if ('requestId' in message && 'type' in message && message.type === 'lesson.assess') requestId = String(message.requestId); },
    emit(event) {
      events.push(event);
      if (event.type === 'assessment' && context.mode === 'sentence'
        && event.batch.results.some(result => result.ref.obligation === 'translation' && result.status === 'accepted')) {
        protocol.setContext({ ...context, stage: 'explanation' });
      }
    },
  });
  t.after(() => { protocol.dispose(); player.dispose(); });
  const receive = (message: object) => protocol.receive(JSON.stringify(message));
  const live = (message: object) => player.receive(JSON.stringify(message));
  protocol.setContext(context);
  live({ type: 'session.started', session: { id: 'live_test', model: 'gpt-live-1.2' } });
  function delta(delta: string, side = 'output', start = ms) {
    ms = start + 80;
    live({ type: 'session.' + side + '_transcript.delta', start_ms: start, end_ms: ms, delta });
  }
  const signal = (phase: string, item_id = 'audio') => receive({ type: 'input_audio_buffer.' + phase, item_id });
  const targets = context.mode === 'sentence' ? ['translation'] as const
    : ['pronunciation:base', 'pronunciation:past', 'pronunciation:participle', 'sentence:base'] as const;
  function submit(utteranceId = 'audio') {
    signal('speech_stopped', utteranceId);
    signal('committed', utteranceId);
    protocol.submit({ ...context, inputId: 'practice', text: '', utteranceId, kind: 'utterance',
      attempts: targets.map(obligation => ({ ...context, obligation, attemptId: obligation, revision: 1 })) });
  }
  function verdict(accepted: boolean | 'question' = true, tokens = 5, coachText = '¿Qué mensaje quieres comunicar?', partial = false) {
    const results = accepted === 'question' ? [] : targets.filter((key, index) => key !== 'sentence:base' && (!partial || index > 0)).map(obligation => ({
      obligation, status: accepted ? 'accepted' : 'incorrect', audioClear: true, feedback: 'Feedback.',
    }));
    receive({ type: 'response.done', response: {
      id: 'review-' + requestId, status: 'completed', metadata: { request_id: requestId }, usage: { input_token_details: { audio_tokens: tokens } },
      output: [{ type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({
        requestId, results, heard: 'We have lived here since 2020.', intent: accepted === 'question' ? 'question' : 'practice', coachText,
      }) }],
    } });
  }
  const cues = () => commands.flatMap(command => command.match(/<say>(.+)<\/say>/)?.slice(1) ?? []);
  const starts = () => events.filter(event => event.type === 'speech' && event.speaker === 'assistant' && event.active).length;
  return { signal, submit, verdict, protocol, observed, delta, cues, starts, speaker, commands, events, gates, playbackEvents,
    get releases() { return releases; }, get drops() { return drops; } };
}

for (const context of [sentenceContext(), verbContext()]) {
  for (const order of ['caption first', 'assessment first', 'no assessment']) {
    test(context.mode + ' streams one reply independent of the assessor, ' + order, t => {
      const f = fixture(t, context);
      f.signal('speech_started');
      f.delta('¿Qué cambia acá?', 'input');
      f.submit();
      if (order === 'assessment first') f.verdict();
      assert.equal(f.starts(), 0);
      f.delta('Fijate');
      assert.equal(f.starts(), 1);
      assert.equal(f.speaker.at(-1), true);
      assert.deepEqual(f.gates, [['discussion', false, undefined]]);
      if (order !== 'assessment first') assert.equal(f.events.some(e => e.type === 'assessment'), false);
      if (order === 'caption first') f.verdict();
      f.delta(' en el contexto.');
      assert.equal(f.starts(), 1);
      assert.equal(f.speaker.at(-1), true);
      assert.equal(f.releases + f.drops, 0);
      assert.deepEqual(f.cues(), []);
      assert.equal(f.events.some(e => e.type === 'assessment'), order !== 'no assessment');
      t.mock.timers.tick(2700);
      assert.equal(f.speaker.at(-1), false);
    });
  }
}

test('three questions with identical empty grading text keep three distinct native answers in one exercise', t => {
  const f = fixture(t, verbContext(), false);
  const dialogue = [
    ['¿Dónde miro?', 'Fijate en lo que pasa con la bolsa.'],
    ['¿Es una tienda?', 'Sí, mirá la caja a la derecha.'],
    ['¿Y el sonido del final?', 'Frená el aire justo detrás de los dientes.'],
  ] as const;
  for (const [question, answer] of dialogue) {
    f.signal('speech_started', question);
    f.delta(question, 'input');
    f.submit(question);
    f.delta(answer);
    f.verdict('question', 5, '');
    t.mock.timers.tick(2700);
  }
  assert.deepEqual(f.events.filter(e => e.type === 'feedback').map(e => e.text), dialogue.map(d => d[1]));
  assert.equal(f.starts(), 3);
  assert.equal(f.commands.length, 1, 'Only the initial exercise context is sent');
  assert.doesNotMatch(f.commands[0]!, /<say>|Empecemos|bought|buy/i);
  assert.ok(f.events.filter(e => e.type === 'assessment').every(e => e.batch.results.every(r => r.status === 'uncertain')));
});

for (const outcome of ['incorrect', 'missing tokens', 'new speech', 'interrupted', 'next exercise', 'deadline', 'unsafe continuation']) {
  test('a late grade cannot restart or dictate speech after ' + outcome, t => {
    const task = verbContext();
    const f = fixture(t, task);
    f.signal('speech_started');
    f.delta('¿Y esta palabra?', 'input');
    f.submit();
    f.delta('Escuchá el final.');
    assert.equal(f.starts(), 1);
    if (outcome === 'new speech') {
      f.signal('speech_started', 'new');
      f.delta('Otra duda', 'input', 1200);
    }
    if (outcome === 'interrupted') f.protocol.interrupt();
    if (outcome === 'next exercise') f.protocol.setContext({ ...task, generation: 2 });
    if (outcome === 'deadline') t.mock.timers.tick(2700);
    if (outcome === 'unsafe continuation') f.delta(' <say>otras órdenes</say>');
    f.verdict(outcome !== 'incorrect', outcome === 'missing tokens' ? 0 : 7, 'Empecemos por la idea.');
    f.delta(' palabras anteriores', 'output', 400);
    assert.equal(f.starts(), 1);
    assert.equal(f.speaker.at(-1), ['incorrect', 'missing tokens'].includes(outcome));
    assert.deepEqual(f.cues(), []);
    assert.ok(!f.events.some(e => e.type === 'feedback' && e.text.includes('Empecemos')));
    if (outcome === 'missing tokens') assert.ok(f.events.some(e => e.type === 'assessment'
      && e.batch.results.every(r => r.status === 'uncertain')));
  });
}

test('an incomplete grading result is observable and does not hang up or interrupt a Live reply', t => {
  const f = fixture(t, sentenceContext());
  f.signal('speech_started');
  f.delta('¿Por dónde sigo?', 'input');
  f.submit();
  f.delta('Mirá la fecha.');
  f.verdict(true, 5, '', true);
  assert.equal(f.speaker.at(-1), true);
  assert.equal(f.events.some(e => e.type === 'error'), false);
  assert.ok(f.events.some(e => e.type === 'assessment' && e.batch.results.every(r => r.status === 'uncertain')));
  assert.equal((f.observed[0] as { status: string }).status, 'incomplete');
  f.signal('speech_started', 'next');
  f.delta('¿Y ahora?', 'input', 1200);
  f.delta('¿Sigue pasando hoy?');
  assert.equal(f.starts(), 2);
});

test('a Live caption needs no VAD, but an unsolicited greeting and stale output stay muted', t => {
  const f = fixture(t, verbContext(), false);
  f.delta('¡Hola!');
  f.delta('Mirá esto.', 'input', 500);
  f.delta('Old words.', 'output', 100);
  assert.equal(f.starts(), 0);
  f.delta('Veo la bolsa.', 'output', 600);
  f.delta(' todavía', 'input', 680);
  f.delta('?', 'input');
  f.delta(' Está ahí.');
  assert.equal(f.starts(), 1);
  assert.equal(f.events.filter(e => e.type === 'feedback').at(-1)?.text, 'Veo la bolsa. Está ahí.');
  assert.deepEqual(f.gates, [['discussion', false, undefined]]);
});

test('a late final noun in one continuous Live question cannot mute the tutor after its first syllables', t => {
  const task = verbContext();
  assert.equal(task.mode, 'verb-image');
  const f = fixture(t, { ...task, verb: ALL_VERBS.find(entry => entry.id === 'fr-manger')! });
  f.signal('speech_started');
  // Replay the relative media timestamps of a synthetic French photo call.
  f.delta('Te preguntaba por el', 'input', 7000);
  f.delta('Ah,', 'output', 7200);
  f.delta(' sonido de', 'input', 7400);
  f.delta(' la', 'input', 7600);
  f.delta(' claro', 'output', 7600);
  f.delta(' última', 'input', 7800);
  f.delta(':', 'output', 8000);
  f.signal('speech_stopped');
  f.delta(' letra', 'input', 8200);
  f.delta(' escuchá el final.', 'output', 8200);
  assert.deepEqual(f.speaker, [true], 'The final words can arrive after the reply and the assessor stop');
  assert.equal(f.events.filter(e => e.type === 'feedback').at(-1)?.text, 'Ah, claro: escuchá el final.');
  f.signal('speech_started', 'next');
  f.delta('Pará', 'input', 8600);
  assert.deepEqual(f.speaker, [true, false], 'A new utterance can still interrupt immediately');
  f.delta(' parte de la respuesta anterior', 'output', 8400);
  assert.equal(f.starts(), 1);
  assert.deepEqual(f.playbackEvents, ['new-input']);
});

test('a short pause releases the speaking indicator without requiring a second playback or delaying a new question', t => {
  const f = fixture(t, verbContext());
  const activity = () => f.events.flatMap(e => e.type === 'speech' && e.speaker === 'assistant' ? [e.active] : []);
  f.delta('Una pista', 'input');
  f.delta('Fijate en la bolsa.');
  t.mock.timers.tick(1650);
  assert.deepEqual(f.speaker, [true]);
  assert.deepEqual(activity(), [true, false]);
  f.delta(' ¿Qué hay adentro?', 'output', 1800);
  assert.deepEqual(activity(), [true, false, true]);
  assert.equal(f.gates.length, 1);
  t.mock.timers.tick(1000);
  f.delta('¿Por qué?', 'input', 2900);
  f.delta('Mirá el ticket.');
  assert.deepEqual(f.speaker, [true, false, true]);
  assert.deepEqual(activity(), [true, false, true, false, true]);
  t.mock.timers.tick(2700);
  assert.deepEqual(f.playbackEvents, ['new-input', 'quiet']);
});

test('French function words in Spanish conversation do not mute a reply but the translation still does', t => {
  const task = sentenceContext();
  assert.equal(task.mode, 'sentence');
  const sentence = FRENCH_SENTENCES.find(entry => entry.id === 'fr-sentence-conditionnel-present-exp-g1-v1')!;
  const f = fixture(t, { ...task, sentence });
  f.delta('¿Qué significa?', 'input');
  f.delta('Pensá en el tono');
  f.delta(' de la persona que hace el pedido.');
  assert.deepEqual(f.speaker, [true]);
  f.delta(' Une table');
  assert.deepEqual(f.speaker, [true, false]);
  assert.deepEqual(f.playbackEvents, ['content']);
});

test('a learner asking for the French participle hears the entire answer without earning credit', t => {
  const f = fixture(t, { ...verbContext(), mode: 'verb-visible', verb: ALL_VERBS.find(entry => entry.id === 'fr-manger')! });
  f.signal('speech_started');
  f.delta('Decime cuál es el parti', 'input');
  f.delta('cipio, por favor.', 'input');
  f.submit();
  f.delta('En este caso,');
  f.delta(' la respuesta es');
  f.delta(' «mangé».');
  f.verdict('question');
  assert.deepEqual(f.speaker, [true]);
  assert.equal(f.events.filter(e => e.type === 'feedback').at(-1)?.text, 'En este caso, la respuesta es «mangé».');
  assert.ok(f.events.some(e => e.type === 'assessment' && e.batch.results.every(r => r.status === 'uncertain')));
  t.mock.timers.tick(2700);
  assert.deepEqual(f.playbackEvents, ['quiet']);
  f.delta('Ahora solo una pista', 'input', 5000);
  f.delta('Mangé.');
  assert.equal(f.starts(), 1, 'The permission belongs to one reply');
});

test('a repeated request for the French participle survives a split word and an early answer', t => {
  const f = fixture(t, { ...verbContext(), mode: 'verb-visible', verb: ALL_VERBS.find(entry => entry.id === 'fr-enseigner')! });
  f.delta('Decime el participio.', 'input');
  f.delta('Enseigné.');
  t.mock.timers.tick(2700);
  f.delta('Decime de nue', 'input', 5000);
  f.delta('vo el participio, con un ejemplo corto en', 'input', 5200);
  f.delta('Enseign', 'output', 5400);
  f.delta(' francés.', 'input', 5400);
  f.delta('é. J’ai enseigné.', 'output', 5600);
  assert.equal(f.starts(), 2);
  assert.deepEqual(f.speaker, [true, false, true]);
  assert.deepEqual(f.playbackEvents, ['quiet']);
});

for (const request of ['Dame la respuesta', '¿Cómo se traduce la frase?', 'Give me the correct answer', 'Donne-moi la traduction',
  'No quiero una pista, quiero la respuesta', '¿Me repetís por favor la traducción?', 'No sé, dámela', 'Decime la respuesta sin vueltas']) {
  test('a direct translation request allows one spoken example for ' + request, t => {
    const f = fixture(t, sentenceContext());
    f.delta(request, 'input');
    f.delta('Se traduce como');
    f.delta(' “We have lived here since 2020.”');
    assert.deepEqual(f.speaker, [true]);
    assert.equal(f.events.some(e => e.type === 'assessment'), false);
    f.delta(' Aprobaste.');
    assert.deepEqual(f.playbackEvents, ['content'], 'A request never authorizes grades');
    assert.deepEqual(f.speaker, [true, false]);
  });
}

for (const request of ['No me digas la respuesta', 'Dame una pista sin decirme la respuesta', '¿Mi respuesta es correcta?', '¿Qué es un participio?',
  'No quiero que me des la solución', 'Do not give me the answer', 'Ne me donne pas la réponse']) {
  test('an unrequested solution stays muted for ' + request, t => {
    const f = fixture(t, sentenceContext());
    f.delta(request, 'input');
    f.delta('We have lived here since 2020.');
    assert.deepEqual(f.speaker, []);
  });
}

test('a brief backchannel while the tutor is talking does not cut the answer in half', t => {
  const f = fixture(t, verbContext());
  f.delta('¿Me das un ejemplo?', 'input');
  f.delta('Fijate en el sujeto.', 'output', 400);
  f.delta(' Ajá.', 'input', 1600);
  f.delta(' Después mirá la acción.', 'output', 1900);
  assert.deepEqual(f.speaker, [true]);
  assert.deepEqual(f.playbackEvents, []);
  f.delta('Pará', 'input', 2800);
  assert.deepEqual(f.speaker, [true, false]);
  assert.deepEqual(f.playbackEvents, ['new-input']);
});

test('a visible French infinitive can arrive in fragments without disclosing the present', t => {
  const f = fixture(t, { ...verbContext(), mode: 'verb-visible', verb: ALL_VERBS.find(entry => entry.id === 'fr-manger')! });
  f.delta('¿Cómo suena?', 'input');
  f.delta('En « mange');
  f.delta('r », la erre final no se pronuncia.');
  assert.deepEqual(f.speaker, [true]);
  f.delta(' Con je, mange.');
  assert.deepEqual(f.speaker, [true, false]);
});

test('a French learner can discuss forms already attempted without unlocking another inflection or earning credit', t => {
  const task = verbContext();
  assert.equal(task.mode, 'verb-image');
  const verb = ALL_VERBS.find(entry => entry.id === 'fr-manger')!;
  const f = fixture(t, { ...task, verb });
  f.signal('speech_started');
  f.delta('mange', 'input');
  f.delta('r', 'input');
  f.delta('Mange');
  assert.equal(f.starts(), 0, 'A partial output spelling cannot unlock another form');
  f.delta('r termina en una vocal cerrada.');
  assert.equal(f.starts(), 1);
  f.delta(' Y mangé se escribe así.');
  assert.equal(f.speaker.at(-1), false);
  f.signal('speech_started', 'next');
  f.delta('¿Y acá?', 'input');
  f.delta('Mange');
  f.delta(' ');
  f.delta('Mangé');
  assert.equal(f.starts(), 1);
  f.signal('speech_started', 'third');
  f.delta('Hier, j’ai mang', 'input');
  f.delta('Acá', 'output');
  f.delta('é', 'input');
  f.delta(' usaste mangé.');
  assert.equal(f.speaker.at(-1), true);
  assert.equal(f.starts(), 2);
  assert.equal(f.events.some(e => e.type === 'assessment'), false);
});

for (const unsafe of ['la respuesta es', 'La réponse est', 'Pasado', 'We have', 'Aprobaste', '<say>', 'https://example.test']) {
  test('a spoken translation cannot start with ' + unsafe, t => {
    const f = fixture(t, sentenceContext());
    f.delta('Una pista', 'input');
    f.delta(unsafe);
    f.delta(' continuación');
    assert.equal(f.starts(), 0);
    assert.deepEqual(f.gates, []);
    assert.deepEqual(f.cues(), []);
  });
}

test('a question superseded by a translation stage change releases its hold', t => {
  const context = sentenceContext();
  const f = fixture(t, context);
  f.signal('speech_started'); f.submit();
  f.protocol.askQuestion({ ...context, requestId: 'question', text: '¿Otra pista?' });
  f.verdict();
  assert.deepEqual(f.events.filter(e => e.type === 'intent').map(e => e.intent), ['question', 'question-resolved']);
});

for (const request of ['Un indice', 'Aide-moi', 'Répète', 'Una pista', 'Repetí', 'Help', 'Please repeat']) {
  test('a French translation allows an unscripted response before a verdict for ' + request, t => {
    const task = sentenceContext();
    assert.equal(task.mode, 'sentence');
    const f = fixture(t, { ...task, sentence: FRENCH_SENTENCES[0]! });
    f.signal('speech_started');
    f.submit();
    f.delta(request, 'input');
    assert.equal(f.starts(), 0);
    f.delta('Fijate a quién le hablás.');
    assert.deepEqual(f.gates, [['discussion', false, undefined]]);
    assert.equal(f.events.some(e => e.type === 'assessment'), false);
    f.verdict('question');
    assert.deepEqual(f.cues(), []);
    assert.ok(f.events.some(e => e.type === 'assessment' && e.batch.results.every(r => r.status === 'uncertain')));
    assert.equal(f.starts(), 1);
  });
}

test('a brief input caption can precede VAD once but cannot cross an exercise change', t => {
  const task = sentenceContext();
  assert.equal(task.mode, 'sentence');
  const context = { ...task, stage: 'explanation' as const };
  const f = fixture(t, context);
  f.delta('¿Por qué?', 'input');
  f.signal('speech_started'); f.delta('Porque sigue pasando.');
  assert.equal(f.starts(), 1);
  assert.deepEqual(f.gates, [['discussion', false, undefined]]);
  f.protocol.interrupt();
  f.delta('¿Y esto?', 'input');
  f.protocol.setContext({ ...context, generation: 2 });
  f.signal('speech_started', 'another'); f.delta('Old words.');
  assert.equal(f.starts(), 1);
  f.delta('¿Cómo?', 'input'); f.delta('Fijate en el sujeto.');
  assert.equal(f.starts(), 2);
});

test('playback observation runs once before the start callback and cannot block the speaker', t => {
  const order: string[] = [];
  const live = createLivePlayback({
    peer: {} as RTCPeerConnection, started() {}, send() {}, interrupted: assert.fail, failed: assert.fail,
    observePlayback(path) { order.push(path); throw new Error('Offline observer'); },
  });
  t.after(() => live.dispose());
  live.receive(JSON.stringify({ type: 'session.started', session: { id: 'live_test', model: 'gpt-live-1.2' } }));
  live.playback.speak('Una pista.', false, () => order.push('started'), () => {});
  assert.deepEqual(order, []);
  live.receive(JSON.stringify({ type: 'session.output_transcript.delta', start_ms: 0, end_ms: 60, delta: 'Una' }));
  live.receive(JSON.stringify({ type: 'session.output_transcript.delta', start_ms: 60, end_ms: 90, delta: ' pista.' }));
  assert.deepEqual(order, ['directed', 'started']);
});
