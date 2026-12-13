import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createSessionRuntime } from '../src/app/session-runtime';
import { createSentenceSession } from '../src/features/sentences/practice-session';
import { SentenceFixtureVoice } from '../src/features/sentences/__fixtures__/voice';
import { sentenceContext } from './helpers/assessment-fixtures';

/** Real routing with injected transcripts and verdicts. No provider or microphone. */
async function setup(t: TestContext) {
  const context = sentenceContext();
  assert.equal(context.mode, 'sentence');
  const { sessionId, sentence } = context;
  const voice = new SentenceFixtureVoice('openai-realtime');
  voice.interrupt = voice.interrupt.bind(voice);
  const runtime = createSessionRuntime(voice, sessionId);
  let writable = true;
  const session = createSentenceSession({ voice: runtime.voice, sessionId, difficulty: sentence.difficulty,
    sentences: [sentence], claimUtterance: runtime.claimUtterance, canWrite: () => writable, onComplete() {} });
  t.after(() => { session.dispose(); runtime.stop(); });
  const start = async () => {
    await runtime.start();
    voice.emit({ type: 'state', state: 'ready', eventId: voice.id(), sessionId });
  };
  await start();
  const settle = (status: Parameters<typeof voice.assess>[0] = 'accepted', input = voice.inputs.at(-1)!) =>
    voice.assess(status, input, { kind: 'audio', utteranceId: input.utteranceId!, audioAvailable: true });
  return { voice, session, start, runtime, settle, freeze() { writable = false; },
    snapshot: () => session.getSnapshot().assessment };
}

test('a quick correction waits for the pending translation and never becomes a competing question', async t => {
  const { voice, settle, snapshot } = await setup(t);
  voice.transcript('We live here.', false, 'first');
  const first = voice.inputs[0]!;
  voice.transcript('We have lived here since 2020.', false, 'second');
  voice.transcript('Duplicate.', false, 'second');
  await Promise.resolve();
  assert.equal(voice.inputs.length, 1);
  settle('incorrect', first);
  await Promise.resolve();
  assert.equal(voice.inputs.length, 2);
  const second = voice.inputs[1]!;
  assert.equal(second.utteranceId, 'second');
  assert.deepEqual(second.attempts.map(ref => ref.obligation), ['translation']);
  settle('accepted', first);
  assert.equal(snapshot().evidence.translation?.status, 'processing');
  settle('accepted', second);
  assert.equal(snapshot().sentenceStage, 'explanation');
  assert.deepEqual(snapshot().interaction.presentationHolds, []);
});

test('a late send rejection cannot turn a newer correction into a connection failure', async t => {
  const { voice, settle, snapshot } = await setup(t);
  let reject!: () => void;
  voice.submitError = new Promise((_, fail) => { reject = () => fail(new Error('Delayed fixture failure')); });
  voice.transcript('Initial translation.', false, 'first');
  voice.submitError = null;
  voice.transcript('Self-correction.', false, 'correction');
  settle('incorrect');
  await Promise.resolve();
  reject();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(voice.inputs.at(-1)?.utteranceId, 'correction');
  assert.equal(snapshot().interaction.connection, 'ready');
  assert.equal(snapshot().evidence.translation?.status, 'processing');
  assert.equal(snapshot().systemError, null);
});

test('a queued translation needs new speech after acceptance', async t => {
  const { voice, session, settle, snapshot } = await setup(t);
  voice.transcript('Translation.', false, 'first');
  voice.transcript('Another translation.', false, 'old');
  settle();
  await Promise.resolve();
  assert.equal(voice.inputs.length, 1);
  assert.equal(snapshot().sentenceStage, 'explanation');
  assert.equal(snapshot().evidence.tense, undefined);
  assert.match(session.getSnapshot().notice, /fresh response/);
  assert.deepEqual(snapshot().interaction.presentationHolds, []);
});

test('earlier speech cannot explain a translation or displace fresh speech after a stage change', async t => {
  const { voice, snapshot, settle } = await setup(t);
  voice.transcript('First translation.', false, 'first');
  voice.transcript('Another translation.', false, 'old');
  settle();
  voice.transcript('The tense.', false, 'fresh');
  voice.transcript('The construction.', false, 'continuation');
  await Promise.resolve();
  assert.deepEqual(voice.inputs.map(input => input.utteranceId), ['first', 'fresh']);
  settle({ tense: 'accepted', structure: 'uncertain', 'meaning-fit': 'uncertain' });
  await Promise.resolve();
  assert.deepEqual(voice.inputs.at(-1)?.attempts.map(ref => ref.obligation), ['structure', 'meaning-fit']);
  assert.equal(voice.inputs.at(-1)?.utteranceId, 'continuation');
  assert.equal(snapshot().evidence.tense?.status, 'accepted');
});

test('queued and fresh questions after explanation completion each reach conversation once', async t => {
  const { voice, settle, snapshot } = await setup(t);
  voice.transcript('Translation.', false, 'translation'); settle();
  voice.transcript('Explanation.', false, 'explanation');
  voice.transcript('Why is that?', false, 'queued');
  settle();
  assert.equal(snapshot().canContinue, false);
  await Promise.resolve();
  voice.transcript('Another question?', false, 'fresh');
  await Promise.resolve();
  assert.deepEqual(voice.inputs.slice(2).map(input => [input.utteranceId, input.attempts]), [['queued', []], ['fresh', []]]);
  assert.equal(snapshot().canContinue, true);
});

test('a burst retains the three latest corrections and skips unclear audio without grading it', async t => {
  const { voice, settle } = await setup(t);
  for (const id of ['first', 'old', 'second', 'unclear', 'last']) voice.transcript(id, id === 'unclear', id);
  await Promise.resolve();
  assert.equal(voice.inputs.length, 1);
  settle('incorrect'); await Promise.resolve();
  settle('incorrect'); await Promise.resolve();
  assert.deepEqual(voice.inputs.map(input => input.utteranceId), ['first', 'second', 'last']);
  assert.ok(voice.inputs.every(input => input.attempts.length === 1));
});

for (const action of ['stop', 'revision', 'skip', 'pause', 'closing', 'dispose'] as const) {
  test(`a queued correction cannot replay after ${action}`, async t => {
    const { voice, session, runtime, start, settle, snapshot, freeze } = await setup(t);
    voice.transcript('Initial translation.', false, 'first');
    voice.transcript('Second translation.', false, 'queued');
    settle('incorrect');
    switch (action) {
      case 'stop': runtime.stop(); await start(); break;
      case 'revision': session.reviseTranslation(); break;
      case 'skip': session.skip(); break;
      case 'pause': session.pause(true); session.pause(false); break;
      case 'closing': freeze(); break;
      case 'dispose': session.dispose(); break;
    }
    await Promise.resolve();
    assert.equal(voice.inputs.length, 1);
    if (action !== 'dispose') assert.deepEqual(snapshot().interaction.presentationHolds, []);
  });
}
