import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { SENTENCES, ALL_SENTENCES } from '../src/content';
import { discussionCue, listenForCue } from '../src/voice/discussion-cues';
import { tutorLines, type TutorCues } from '../src/voice/tutor-cues';
import { explanationObservation } from '../server/oral-assessment';
import { createLivePlayback } from '../src/voice/live';

const sentence = SENTENCES.find(s => s.id === 'sentence-ps-bread')!;
const choose = discussionCue(sentence, 'He buys bread every morning.')!;
const drain = () => new Promise<void>(resolve => setImmediate(resolve));

test('only recognized grammar topics in an accepted construction get a prepared teaching point', () => {
  assert.equal(choose('¿Por qué se agrega una ese al verbo?'), tutorLines['third-person-reason']);
  assert.equal(choose('¿Por qué se agrega unas al verbo?'), tutorLines['third-person-reason']);
  assert.equal(choose('Porque se agrega una ese al verbo'), tutorLines['third-person-reason']);
  assert.equal(choose('¿Cómo uso ese verbo?'), undefined);
  assert.equal(choose('Why does the verb end in S?'), tutorLines['third-person-reason']);
  assert.equal(choose('El tiempo verbal es el presente simple.'), tutorLines['present-simple-form']);
  assert.equal(choose('Usé pasado simple porque ya terminó.'), tutorLines['habit-contrast']);
  assert.equal(choose('¿Cómo uso el auxiliar does?'), tutorLines['auxiliary-do']);
  assert.equal(choose('Why do I use does?'), tutorLines['auxiliary-do']);
  assert.equal(choose('Why do we use the present simple for a habit?'), tutorLines['present-habit']);
  assert.equal(choose('How do I use this verb?'), undefined);
  for (const other of ['¿Cómo lo digo?', '¿Por qué se agrega una S al plural del verbo?', 'Repetí más lento',
    'Usé pasado simple, perdón, presente simple.', 'Usé presente simple con el verbo en tercera persona.',
    'No usé pasado simple.', 'Stop', '¿Qué significa mi oración?', 'Pasado simple o presente simple']) {
    assert.equal(choose(other), undefined, other);
  }
  assert.equal(discussionCue(sentence, 'A different grammatical translation.'), undefined);
  const french = ALL_SENTENCES.find(s => s.language === 'fr')!;
  assert.equal(discussionCue(french, french.alternatives[0]!.text), undefined);
  const exception = { ...sentence, alternatives: [{ ...sentence.alternatives[0]!, text: 'She is here.' }] };
  assert.equal(discussionCue(exception, 'She is here.')?.('¿Por qué se agrega una ese al verbo?'), undefined);
});

test('semantic observations recognize isolated labels and abstain on self-corrections', () => {
  assert.deepEqual(explanationObservation('El tiempo verbal que elegí es el pasado simple.'),
    { tense: 'past-simple', bare: true, question: false });
  assert.equal(explanationObservation('Usé el pasado simple, perdón, el presente.').tense, undefined);
  assert.equal(explanationObservation('¿Por qué se usa el presente simple?').question, true);
  for (const question of ['¿Cómo uso el auxiliar does?', '¿Es el presente simple?', 'Cómo uso el auxiliar',
    'How do I form this', 'When should I use this tense', 'What does this mean', 'Present simple?']) {
    assert.equal(explanationObservation(question).question, true, question);
  }
  assert.equal(explanationObservation('The tense is present perfect continuous.').tense, 'present-perfect-continuous');
  assert.equal(explanationObservation('I used the simple past because it ended.').bare, false);
});

function player(t: TestContext, prepare: TutorCues['prepare'] = async () => true) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const started: string[] = [];
  let aborted = 0;
  const quick = listenForCue({ choose, cues: { prepare, play(text, signal) {
    signal.addEventListener('abort', () => { aborted++; });
    return Promise.resolve(text.length / 20);
  }, dispose() {} }, started(text) { started.push(text); }, ended: assert.fail });
  t.after(() => quick.cancel());
  return { quick, started, aborted: () => aborted };
}

test('a late fragment cannot introduce a new coaching topic after speech stop', async t => {
  const { quick, started } = player(t);
  quick.stopped();
  quick.input('Usé pasado simple.');
  await drain();
  assert.deepEqual(started, []);
});

test('a late decode never overtakes a native reply or a self-correction', async t => {
  let release!: () => void;
  const pending = new Promise<boolean>(resolve => { release = () => resolve(true); });
  const { quick, started } = player(t, () => pending);
  quick.input('Usé el pasado simple');
  quick.input(', perdón, el presente simple.');
  quick.stopped();
  release();
  await drain();
  assert.deepEqual(started, []);
  quick.cancel();
  quick.input('El tiempo verbal es el presente simple.');
  await drain();
  assert.deepEqual(started, []);
});

test('a split question waits for speech stop without a meter and plays once', async t => {
  const { quick, started, aborted } = player(t);
  quick.input('¿Por qué se agre');
  quick.input('ga una ese al verbo');
  await drain();
  assert.deepEqual(started, []);
  quick.stopped();
  await drain();
  quick.input(' en presente?');
  quick.stopped();
  await drain();
  assert.deepEqual(started, [tutorLines['third-person-reason']]);
  quick.cancel();
  assert.equal(aborted(), 1);
});

test('local silence needs fresh samples and a pause in mid-sentence does not start coaching', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 0, level = 0.1, starts = 0, closed = 0;
  t.mock.method(performance, 'now', () => time);
  const quick = listenForCue({ choose, meter: { level: () => level, close() { closed++; } },
    cues: { prepare: async () => true, play: async () => 1, dispose() {} },
    started() { starts++; }, ended: assert.fail });
  t.after(() => quick.cancel());
  function sample(ms = 40) { time += ms; t.mock.timers.tick(ms); }
  quick.input('Usé pasado simple');
  await drain();
  sample();
  level = 0;
  for (let i = 0; i < 6; i++) sample();
  level = 0.12;
  sample();
  level = 0;
  sample(600);
  for (let i = 0; i < 8; i++) sample();
  await drain();
  assert.equal(starts, 0);
  sample();
  await drain();
  assert.equal(starts, 1);
  assert.equal(closed, 1);
  quick.stopped();
  quick.cancel();
  assert.equal(closed, 1);
});

test('a topic found after a previous sentence fragment cannot endorse an unrelated claim', () => {
  assert.equal(choose('No sé si hay que decir que usé el pasado simple.'), undefined);
  assert.equal(choose('I used the present perfect but I meant the present simple.'), undefined);
  assert.equal(choose('Usé el pasado simple. Me corrijo, es presente simple.'), undefined);
  assert.equal(choose('¿Podés repetir cómo se agrega la ese al verbo?'), undefined);
  assert.equal(choose('Usé el pasado'), undefined);
  assert.equal(choose('¿Cómo uso la ese en la tercera persona del pasado simple?'), undefined);
  assert.equal(choose('¿Por qué se agrega un apostrophe s al verbo?'), undefined);
});

test('a prepared response owns playback through a late Live fragment and is immediately interruptible', async t => {
  const starts: [string, boolean | undefined][] = [];
  let aborted = 0;
  const live = createLivePlayback({
    peer: {} as RTCPeerConnection, started() {}, send() {}, interrupted: assert.fail, failed: assert.fail,
    cues: { prepare: async () => true, dispose() {}, play(_text, signal) {
      signal.addEventListener('abort', () => { aborted++; });
      return Promise.resolve(3);
    } },
  });
  t.after(() => live.dispose());
  const receive = (e: object) => live.receive(JSON.stringify(e));
  receive({ type: 'session.started', session: { id: 'live_test', model: 'gpt-live-1.1', audio: { output: { voice: 'calandria' } } } });
  const listen = (speaking: boolean) => live.playback.listen!(['¿Cómo?'], (text, buffered) => starts.push([text, buffered]),
    () => assert.fail('Unexpected end of an interrupted line'), speaking, { cue: choose, allow: () => true, update: assert.fail });
  listen(true);
  receive({ type: 'session.input_transcript.delta', start_ms: 0, end_ms: 150, delta: 'El tiempo verbal es el presente simple.' });
  await drain();
  receive({ type: 'session.output_transcript.delta', start_ms: 150, end_ms: 200, delta: 'Otra' });
  assert.deepEqual(starts, []);
  listen(false);
  await drain();
  receive({ type: 'session.output_transcript.delta', start_ms: 200, end_ms: 300, delta: 'respuesta.' });
  assert.deepEqual(starts, [[tutorLines['present-simple-form'], true]]);
  live.playback.interrupt();
  assert.equal(aborted, 1);
  listen(false);
  receive({ type: 'session.input_transcript.delta', start_ms: 320, end_ms: 400, delta: 'El tiempo verbal es el pasado simple.' });
  await drain();
  assert.equal(starts.length, 1);
});
