import assert from 'node:assert/strict';
import test from 'node:test';
import type { SentenceEntry } from '../src/contracts';
import { ALL_SENTENCES, FRENCH_SENTENCES, SENTENCES } from '../src/content/sentences';
import { tenseFocus } from '../src/content/tense-focus';
import { lookupVerb } from '../src/features/sentences/local-dictionary';
import { compareWrittenTranslation } from '../src/features/sentences/written-comparison';
import { createSentenceWrittenPractice } from '../src/features/sentences/written-practice';

const practice = (sentence: SentenceEntry) => createSentenceWrittenPractice({
  sentence, userId: 'learner', identity: { sessionId: 'session', exerciseId: 'exercise', generation: 1 },
});

test('ordinary words that name inherited properties are safe before and after draft recovery', () => {
  const sentence = SENTENCES[0]!;
  const draft = 'The constructor finishes tomorrow.';
  const original = practice(sentence);
  original.edit(draft);
  for (const finalized of [false, true]) {
    if (finalized) original.finalize();
    const restored = practice(sentence);
    assert.equal(restored.restoreWrittenPractice(original.snapshotWrittenPractice()), true);
    assert.equal(restored.getSnapshot().draft, draft);
    restored.finalize();
    assert.equal(restored.getSnapshot().result?.status, 'different');
    restored.edit(sentence.alternatives[0]!.text);
    restored.finalize();
    assert.equal(restored.getSnapshot().result?.status, 'matched');
  }
});

test('subject-first French questions need a question mark, including variants with typographical spacing', () => {
  const prompts = new Set<string>();
  for (const sentence of FRENCH_SENTENCES) for (const { text } of sentence.alternatives) {
    if (!/^(?:Vous|Tu) .+\?$/u.test(text)) continue;
    prompts.add(sentence.id);
    const body = text.slice(0, -1).trimEnd();
    for (const suffix of ['', '.', '!']) {
      const result = compareWrittenTranslation(body + suffix, sentence.alternatives);
      assert.equal(result.status, 'different', text);
      assert.equal(result.missingQuestionMark, true);
    }
    for (const suffix of ['?', '\u202f?', '\u00a0? ']) {
      assert.equal(compareWrittenTranslation(body + suffix, sentence.alternatives).status, 'matched');
    }
  }
  assert.ok(prompts.size >= 4);
});

test('newly recognized drafts and formerly accepted statements keep event history without replay', () => {
  const sentence = FRENCH_SENTENCES.find(row => row.id === 'fr-sentence-present-g2-v2')!;
  const previous = practice({ ...sentence, alternatives: sentence.alternatives.slice(0, 2) });
  previous.edit('Recevez-vous le courrier ici ?');
  previous.finalize();
  assert.equal(previous.getSnapshot().result?.status, 'different');
  const current = practice(sentence);
  assert.ok(current.restoreWrittenPractice(previous.snapshotWrittenPractice()));
  assert.equal(current.getSnapshot().result?.status, 'matched');
  assert.deepEqual(current.snapshotWrittenPractice(), previous.snapshotWrittenPractice());
  current.selectTense('fr-present');
  assert.ok(practice(sentence).restoreWrittenPractice(current.snapshotWrittenPractice()));

  const old = practice(sentence);
  old.edit('Vous recevez le courrier ici ?');
  old.finalize();
  old.selectTense('fr-present');
  const legacy = { ...old.snapshotWrittenPractice()!, draft: 'Vous recevez le courrier ici.' };
  const restored = practice(sentence);
  assert.equal(restored.restoreWrittenPractice({ ...legacy, draft: 'Unrelated text' }), false);
  assert.ok(restored.restoreWrittenPractice(legacy));
  assert.deepEqual(restored.snapshotWrittenPractice(), legacy);
  assert.equal(restored.getSnapshot().selectedTense, null);
  assert.equal(restored.getSnapshot().result?.missingQuestionMark, true);
  restored.edit('Vous recevez le courrier ici ?');
  assert.deepEqual(restored.snapshotWrittenPractice()!.events.slice(-2).map(event => event.kind),
    ['attempt-invalidated', 'attempt-invalidated']);
});

test('dictionary uses the actual draft for auxiliaries and transport, with a general fallback', () => {
  assert.match(lookupVerb('en', 'been', 'I have been drawing.')?.usage ?? '', /auxiliar/);
  assert.match(lookupVerb('en', 'did', 'Where did they live last year?')?.usage ?? '', /pregunta/);
  assert.match(lookupVerb('fr', 'prends', 'Je prends le train.')?.usage ?? '', /transporte/);
  assert.equal(lookupVerb('en', 'did', 'I did the dishes.')?.usage, undefined);
  assert.equal(lookupVerb('en', 'do', 'What do you do?')?.usage, undefined);
  assert.equal(lookupVerb('fr', 'prends', 'Je prends le livre.')?.usage, undefined);
});

test('coordinated clauses identify the action that determines the expected tense', () => {
  const targets = ALL_SENTENCES.filter(entry => tenseFocus(entry.id));
  const portuguese = targets.filter(entry => entry.language === 'pt');
  assert.equal(portuguese.length, 169);
  assert.equal(tenseFocus(portuguese.find(entry => entry.spanish === '¿Quién cuidará al gato mientras estamos fuera?')!.id), 'cuidar al gato');
  assert.ok(portuguese.every(entry => tenseFocus(entry.id)!.trim().length > 2 && entry.alternatives[0]!.tense.startsWith('pt-')));
  assert.deepEqual(targets.filter(entry => entry.language !== 'pt').map(entry => [tenseFocus(entry.id), entry.alternatives[0]!.tense]), [
    ['mover los muebles', 'past-perfect-continuous'],
    ['comer la fruta', 'fr-conditionnel-present'],
    ['leer el mensaje', 'fr-passe-recent'],
    ['rechazar la solicitud', 'fr-passe-recent'],
  ]);
});
