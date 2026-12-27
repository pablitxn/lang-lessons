import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { assessSpelling } from '../src/assessment/spelling';
import { ALL_VERBS, FRENCH_VERBS, FRENCH_VERB_PHOTOS, VERB_PHOTOS, verbPictureInformation } from '../src/content/verbs';
import type { PracticeEvent, ProgressSink } from '../src/contracts';
import { FrenchVerbNotes } from '../src/features/verbs/VerbFormSummary';
import { VerbFixtureAdapter } from '../src/features/verbs/__fixtures__/adapter';
import { createVerbSession } from '../src/features/verbs/session';
import { createMockVoiceAdapter } from '../src/voice/mock';

function captureProgress(sessionId: string) {
  const events: PracticeEvent[] = [];
  const current = { sessionId, journalRevision: 0 };
  const progressSink: ProgressSink = {
    async submit(batch) {
      events.push(...batch);
      return { status: 'committed', acknowledgments: [], current };
    },
    async flush() { return current; },
  };
  return { events, progressSink };
}

test('picture history restores corrections without reporting another attempt until the learner edits', async () => {
  const sessionId = 'picture-history';
  const { events, progressSink } = captureProgress(sessionId);
  const voice = createMockVoiceAdapter();
  await voice.connect({ sessionId, signal: new AbortController().signal });
  const session = createVerbSession({
    voice, sessionId, mode: 'verb-image', writtenPracticeUserId: 'student', progressSink,
    random: () => 0, onComplete: () => assert.fail('Spelling cannot complete oral work'),
  });
  try {
    session.edit('past', 'wuz'); session.finalize('past', 'wuz');
    session.edit('participle', 'been'); session.finalize('participle', 'been');
    await Promise.resolve();
    const results = () => events.filter(event => event.kind === 'attempt-result').map(event => event.result);
    assert.deepEqual(results(), ['incorrect', 'accepted']);
    const original = [...events];
    for (let visit = 0; visit < 2; visit++) {
      assert.equal(session.skip(), true);
      assert.equal(session.previous(), true);
      assert.equal(session.getSnapshot().assessment.evidence['spelling:past']?.status, 'incorrect');
      assert.equal(session.getSnapshot().assessment.evidence['spelling:participle']?.status, 'accepted');
      assert.equal(session.snapshotWrittenPractice()!.records.filter(record => record.finalized).length, 2);
      session.finalize('past', 'wuz');
      session.controller.setInteraction({ inputFocused: true });
      await Promise.resolve();
      assert.deepEqual(events, original);
    }
    session.edit('past', 'was'); session.finalize('past', 'was');
    await Promise.resolve();
    assert.deepEqual(results(), ['incorrect', 'accepted', 'accepted']);
    assert.equal(events.at(-1)?.ref.obligation, 'spelling:past');
    assert.equal(events.at(-1)?.ref.exerciseId, session.getSnapshot().assessment.exerciseId);
  } finally { session.dispose(); voice.disconnect(); }
});

test('immediate navigation reports each pending spelling once on its original visit and ignores late replies', () => {
  const sessionId = 'pending-history';
  const { events, progressSink } = captureProgress(sessionId);
  const voice = new VerbFixtureAdapter(sessionId);
  const session = createVerbSession({
    voice, sessionId, mode: 'verb-image', progressSink, random: () => 0,
    onComplete: () => assert.fail('Spelling cannot complete oral work'),
  });
  try {
    session.edit('past', 'wuz'); session.finalize('past', 'wuz');
    session.edit('participle', 'been'); session.finalize('participle', 'been');
    const [past, participle] = voice.inputs;
    assert.equal(session.getSnapshot().assessment.evidence['spelling:past']?.status, 'processing');
    assert.equal(events.length, 0);
    session.skip();
    assert.deepEqual(events.map(event => event.ref), [past!.attempts[0], participle!.attempts[0]]);
    assert.deepEqual(events.map(event => event.kind === 'attempt-result' && event.result), ['incorrect', 'accepted']);
    assert.ok(events.every(event => event.source === 'typed'));
    session.previous();
    voice.settle(past!, 'accepted'); voice.settle(participle!, 'incorrect');
    assert.equal(session.getSnapshot().assessment.evidence['spelling:past']?.status, 'incorrect');
    assert.equal(session.getSnapshot().assessment.evidence['spelling:participle']?.status, 'accepted');
    session.skip(); session.previous();
    assert.equal(events.length, 2);
    assert.equal(voice.inputs.length, 2);
  } finally { session.dispose(); }
});

test('previously finalized puis is checked against the current forms without resubmitting its old result', () => {
  const sessionId = 'saved-pouvoir';
  const { events, progressSink } = captureProgress(sessionId);
  const verb = FRENCH_VERBS.find(entry => entry.id === 'fr-pouvoir')!;
  const session = createVerbSession({
    voice: new VerbFixtureAdapter(sessionId, true), sessionId, mode: 'verb-visible', language: 'fr',
    writtenPracticeUserId: 'student', progressSink, random: () => 0, onComplete() {},
  });
  try {
    const saved = {
      ...session.snapshotWrittenPractice()!, identity: { sessionId, exerciseId: 'saved', generation: 4 },
      verbId: verb.id, photoSrc: verb.image.src, drafts: { infinitive: '', present: 'puis', participle: 'pu' },
      records: [
        { form: 'present', attemptId: 'old-present', revision: 6, finalized: true },
        { form: 'participle', attemptId: 'old-participle', revision: 3, finalized: true },
      ],
    };
    assert.ok(session.restoreWrittenPractice(saved));
    assert.equal(session.getSnapshot().writtenComplete, true);
    assert.deepEqual(session.snapshotWrittenPractice(), saved);
    session.finalize('present', 'puis');
    assert.equal(events.length, 0);
    session.edit('present', 'peux'); session.finalize('present', 'peux');
    assert.deepEqual(events.map(event => event.ref.revision), [7, 8]);
  } finally { session.dispose(); }
});

test('a saved photo replaces the reserved photo without repeating a verb-photo pair in the first rotation', () => {
  for (const language of ['en', 'fr'] as const) {
    const photos = language === 'fr' ? FRENCH_VERB_PHOTOS : VERB_PHOTOS;
    const sessionId = `photo-restore-${language}`;
    const session = createVerbSession({
      voice: new VerbFixtureAdapter(sessionId), sessionId, mode: 'verb-image', language,
      writtenPracticeUserId: 'student', random: () => 0, onComplete() {},
    });
    try {
      const saved = session.snapshotWrittenPractice()!;
      const verbId = language === 'en' ? 'be' : 'fr-dire';
      const photoSrc = photos.filter(photo => photo.verbId === verbId)[1]!.src;
      assert.equal(session.restoreWrittenPractice({
        ...saved, identity: { ...saved.identity, exerciseId: 'saved' }, verbId, photoSrc,
      }), true);
      assert.equal(session.snapshotWrittenPractice()!.photoSrc, photoSrc);
      const seen = new Set<string>();
      for (let index = 0; index < photos.length; index++) {
        if (index) assert.equal(session.skip(), true);
        const current = session.snapshotWrittenPractice()!;
        seen.add(`${current.verbId}:${current.photoSrc}`);
      }
      assert.deepEqual(seen, new Set(photos.map(photo => `${photo.verbId}:${photo.src}`)));
    } finally { session.dispose(); }
  }
});

test('French picture help uses the selected verb and photo, with visible context and no written answer', () => {
  for (const photo of FRENCH_VERB_PHOTOS) {
    const verb = FRENCH_VERBS.find(entry => entry.id === photo.verbId)!;
    const help = verbPictureInformation({ ...verb, image: photo });
    assert.equal(help, photo.tooltip_fr);
    assert.ok(help.length > 30 && help.length <= 180);
    assert.notEqual(help, photo.tooltip_es);
    const words = help.toLowerCase().match(/\p{L}+/gu)!;
    for (const form of Object.values(verb.forms)) for (const answer of form.accepted) {
      assert.ok(!words.includes(answer), `${photo.asset_id} reveals ${answer}`);
    }
    if (photo.src.endsWith('be-1882246.jpg')) assert.doesNotMatch(help, /\bmer\b/iu);
    if (/choose-(6347547|8084471)\.jpg$/u.test(photo.src)) assert.doesNotMatch(help, /fruit/iu);
    if (photo.src.includes('/bring-')) assert.doesNotMatch(help, /bouquet|fleurs/iu);
  }
});

test('variant sound hints pair numbered sounds without showing the spelling before completion', () => {
  for (const verb of ALL_VERBS) for (const form of Object.values(verb.forms)) {
    const words = form.spanishSoundGuide.toLowerCase().match(/\p{L}+/gu)!;
    for (const answer of form.accepted) {
      assert.ok(!words.includes(answer), `${verb.id} reveals ${answer}`);
      assert.ok(!form.ipa.includes(`${answer}:`));
    }
    if (verb.language !== 'fr' && form.accepted.length > 1) {
      assert.match(form.ipa, /^1\. \/.+\/ · 2\. \/.+\/$/u);
      assert.match(form.spanishSoundGuide, /^1\. .+ · 2\. .+/u);
    }
  }
});

test('pouvoir accepts both first-person forms and teaches the formal use after completion', () => {
  const verb = FRENCH_VERBS.find(entry => entry.id === 'fr-pouvoir')!;
  const identity = { sessionId: 'fr', exerciseId: 'pouvoir', generation: 1 };
  const context = { ...identity, mode: 'verb-visible' as const, language: 'fr' as const, verb };
  const ref = { ...identity, obligation: 'spelling:present' as const, attemptId: 'attempt', revision: 1 };
  for (const value of ['peux', 'puis']) assert.equal(assessSpelling(context, ref, value, 'typed').status, 'accepted');
  for (const value of ['je puis', 'peut']) assert.equal(assessSpelling(context, ref, value, 'typed').status, 'incorrect');
  assert.equal(verb.forms.present.ipa, '/pø/ · /pɥi/');
  const notes = renderToStaticMarkup(createElement(FrenchVerbNotes, { verb }));
  assert.match(notes, /<summary>Conjugaison et remarques<\/summary>/u);
  assert.match(notes, /je peux · tu peux .* ils \/ elles peuvent/u);
  assert.match(notes, /Je puis.*formal/u);
  assert.match(notes, /masculino singular/u);
  assert.match(notes, /Auxiliaire du passé composé.*avoir/u);
  const avoir = FRENCH_VERBS.find(entry => entry.id === 'fr-avoir')!;
  assert.match(renderToStaticMarkup(createElement(FrenchVerbNotes, { verb: avoir })), /j’ai · tu as/u);
});
