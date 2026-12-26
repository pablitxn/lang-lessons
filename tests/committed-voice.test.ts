import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createSessionRuntime } from '../src/app/session-runtime';
import type { LessonMode, VoiceEvent } from '../src/contracts';
import { createSentenceSession } from '../src/features/sentences/practice-session';
import { SentenceFixtureVoice } from '../src/features/sentences/__fixtures__/voice';
import { createVerbSession } from '../src/features/verbs/session';
import { sentenceContext } from './helpers/assessment-fixtures';

const drain = () => new Promise<void>(resolve => setImmediate(resolve));

/** Injected audio references only. No WebRTC, microphone or provider inference. */
async function setup(t: TestContext, mode: Exclude<LessonMode, 'situations'>) {
  const context = sentenceContext();
  assert.equal(context.mode, 'sentence');
  const { sessionId, sentence } = context;
  const voice = new SentenceFixtureVoice('openai-realtime');
  voice.interrupt = voice.interrupt.bind(voice);
  const runtime = createSessionRuntime(voice, sessionId);
  let writable = true;
  const options = { sessionId, voice: runtime.voice, claimUtterance: runtime.claimUtterance,
    canWrite: () => writable, random: () => 0, onComplete() {} };
  const session = mode === 'sentence'
    ? createSentenceSession({ ...options, sentences: [sentence], difficulty: sentence.difficulty })
    : createVerbSession({ ...options, mode });
  t.after(() => { session.dispose(); runtime.stop(); });
  await runtime.start();
  voice.emit({ type: 'state', state: 'ready', eventId: voice.id(), sessionId });
  function commit(utteranceId: string) {
    const identity = voice.context;
    const event: Extract<VoiceEvent, { type: 'audio-committed' }> = {
      type: 'audio-committed', sessionId, identity, utteranceId, eventId: voice.id(),
      text: '', uncertain: false, final: true,
      ...(identity.mode === 'sentence' ? { sentenceScope: { capturedStage: identity.stage, eligible: true } } : {}),
    };
    voice.emit(event);
    return event;
  }
  function settle(status: 'accepted' | 'incorrect' = 'accepted') {
    const input = voice.inputs.at(-1)!;
    voice.assess(status, input, { kind: 'audio', utteranceId: input.utteranceId!, audioAvailable: true });
  }
  function caption() {
    const view = session.getSnapshot();
    return 'lastResponse' in view ? view.lastResponse : view.lastUtterance;
  }
  return { voice, session, runtime, commit, caption, settle, freeze() { writable = false; } };
}

for (const mode of ['sentence', 'verb-image', 'verb-visible'] as const) {
  test(`${mode} submits confirmed audio before transcription, then displays only the latest caption`, async t => {
    const { voice, session, commit, caption, settle } = await setup(t, mode);
    const first = commit('one');
    voice.emit(first);
    await drain();
    assert.equal(voice.inputs.length, 1);
    assert.equal(voice.inputs[0]?.utteranceId, 'one');
    assert.equal(voice.inputs[0]?.text, '');
    assert.equal(voice.inputs[0]?.attempts.length, mode === 'sentence' ? 1 : 7);
    const key = mode === 'sentence' ? 'translation' : 'meaning';
    assert.equal(session.getSnapshot().assessment.evidence[key]?.status, 'processing');
    commit('two');
    voice.transcript('Correction.', false, 'two');
    voice.transcript('Abandoned answer.', false, 'one');
    voice.transcript('Duplicate.', false, 'two');
    await drain();
    assert.equal(caption(), 'Correction.');
    assert.equal(voice.inputs.length, 1);
    settle('incorrect');
    await drain();
    assert.deepEqual(voice.inputs.map(input => input.utteranceId), ['one', 'two']);
    assert.equal(caption(), 'Correction.');
    assert.equal(session.getSnapshot().assessment.evidence[key]?.status, 'processing');
    settle();
    assert.equal(session.getSnapshot().assessment.evidence[key]?.status, 'accepted');
    assert.deepEqual(session.getSnapshot().assessment.interaction.presentationHolds, []);
  });

  test(`${mode} keeps failed captions separate from committed evidence, and ignores frozen or replaced turns`, async t => {
    const { voice, session, commit, caption, settle, freeze } = await setup(t, mode);
    const old = commit('old');
    await drain();
    voice.transcript('', true, 'old');
    settle();
    assert.equal(session.getSnapshot().assessment.evidence[mode === 'sentence' ? 'translation' : 'meaning']?.status, 'accepted');
    assert.equal(session.skip(), true);
    voice.emit({ ...old, type: 'transcript', text: 'Previous exercise.' });
    freeze();
    commit('closed');
    voice.transcript('During close.', false, 'closed');
    await drain();
    assert.equal(caption(), '');
    assert.equal(voice.inputs.length, 1);
    assert.deepEqual(session.getSnapshot().assessment.evidence, {});
  });

  test(`${mode} keeps transcript-only compatibility but never sends blank text as oral evidence`, async t => {
    const { voice, commit, caption } = await setup(t, mode);
    voice.transcript('   ', false, 'empty');
    await drain();
    assert.equal(voice.inputs.length, 0);
    voice.transcript('Legacy response.', false, 'legacy');
    commit('legacy');
    await drain();
    assert.equal(voice.inputs.length, 1);
    assert.equal(voice.inputs[0]?.text, 'Legacy response.');
    assert.equal(caption(), 'Legacy response.');
  });

  test(`${mode} cannot replay queued audio or a late caption after a restart`, async t => {
    const { voice, session, commit, caption, runtime } = await setup(t, mode);
    commit('first');
    await drain();
    commit('pending');
    runtime.stop();
    await runtime.start();
    voice.emit({ type: 'state', state: 'ready', eventId: voice.id(), sessionId: voice.context.sessionId });
    voice.transcript('Old caption.', false, 'pending');
    await drain();
    assert.equal(caption(), '');
    assert.deepEqual(voice.inputs.map(input => input.utteranceId), ['first']);
    assert.deepEqual(session.getSnapshot().assessment.interaction.presentationHolds, []);
  });
}

test('a late translation caption can follow its verdict but can never count as an explanation', async t => {
  const { voice, session, commit, caption, settle } = await setup(t, 'sentence');
  const translation = commit('translation');
  settle();
  assert.equal(session.getSnapshot().assessment.sentenceStage, 'explanation');
  voice.emit({ ...translation, type: 'transcript', text: 'We have lived here since 2020.',
    sentenceScope: { capturedStage: 'translation', eligible: false } });
  await drain();
  assert.equal(caption(), 'We have lived here since 2020.');
  assert.equal(voice.inputs.length, 1);
  assert.equal(session.getSnapshot().assessment.evidence.tense, undefined);
  commit('explanation');
  commit('follow-up');
  settle();
  await drain();
  voice.transcript('Why is that?', false, 'follow-up');
  commit('fresh-question');
  voice.transcript('How about this?', false, 'fresh-question');
  await drain();
  assert.deepEqual(voice.inputs.slice(2).map(input => [input.utteranceId, input.attempts]),
    [['follow-up', []], ['fresh-question', []]]);
});

test('a revised translation invalidates late display and queued audio without reviving attempts', async t => {
  const { voice, session, commit, caption } = await setup(t, 'sentence');
  commit('first');
  commit('queued');
  assert.ok('reviseTranslation' in session);
  session.reviseTranslation();
  voice.transcript('Before revision.', false, 'queued');
  await drain();
  assert.equal(caption(), '');
  assert.equal(voice.inputs.length, 1);
  assert.equal(session.getSnapshot().assessment.evidence.translation?.status, 'not-attempted');
});
