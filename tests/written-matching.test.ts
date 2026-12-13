import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_SENTENCES, SENTENCES } from '../src/content/sentences';
import type { TranslationAlternative } from '../src/contracts';
import { compareWrittenTranslation, reviewedFeedbackSegments } from '../src/features/sentences/written-comparison';
import { createSentenceWrittenPractice } from '../src/features/sentences/written-practice';

test('lesson verdicts preserve the exact authored reference and the same reviewed feedback in both languages', () => {
  for (const sentence of ALL_SENTENCES) {
    const language = sentence.language ?? 'en';
    const drafts = sentence.alternatives.map(example => example.text);
    drafts.push('Another sentence with no matching reference.');
    for (const draft of drafts) {
      const detailed = compareWrittenTranslation(draft, sentence.alternatives, language);
      const verdict = compareWrittenTranslation(draft, sentence.alternatives, language, 'verdict');
      assert.equal(verdict.status, detailed.status, sentence.id);
      assert.equal(verdict.matchedAlternative, detailed.matchedAlternative, sentence.id);
      assert.deepEqual(reviewedFeedbackSegments(verdict), reviewedFeedbackSegments(detailed));
    }
  }
});

test('matching uses the first normalized reference, including ambiguous contractions and French punctuation', () => {
  const first: TranslationAlternative = { text: 'He has finished.', tense: 'present-perfect', explanation: 'First' };
  const second = { ...first, text: "He's finished.", explanation: 'Second' };
  const draft = '  HE’S   finished! ';
  assert.equal(compareWrittenTranslation(draft, [first, second], 'en', 'verdict').matchedAlternative, first);
  assert.equal(compareWrittenTranslation(draft, [second, first], 'en', 'verdict').matchedAlternative, second);
  assert.equal(compareWrittenTranslation(second.text, [first, second], 'en', 'verdict').matchedAlternative, first);

  const question: TranslationAlternative = { text: 'Tu as déjà mangé ?', tense: 'fr-passe-compose', explanation: 'Question' };
  const statement = { ...question, text: 'Tu as déjà mangé.' };
  const unpunctuated = 'Tu as déjà mangé'.normalize('NFD');
  const check = (text: string) => compareWrittenTranslation(text, [question, statement], 'fr', 'verdict');
  const result = check(unpunctuated);
  assert.equal(result.status, 'different');
  assert.equal(result.missingQuestionMark, true);
  assert.equal(result.closestAlternative, question);
  assert.equal(check(statement.text).missingQuestionMark, true);
  assert.equal(check(unpunctuated + '\u202f? ').matchedAlternative, question);
  assert.equal(check('Tu as deja mange ?').matchedAlternative, undefined);
});

test('Latin matching preserves word boundaries, spacing and empty punctuation across both comparison modes', () => {
  const example: TranslationAlternative = { text: '“I cannot go,” he said.', tense: 'past-simple', explanation: 'Example' };
  for (const detail of ['alignment', 'verdict'] as const) {
    const check = (draft: string) => compareWrittenTranslation(draft, [example], 'en', detail);
    assert.equal(check(' "I\u00a0  can\u202fnot GO," he said! ? . ').matchedAlternative, example);
    assert.equal(check('“I CAN’T go,” he said.').matchedAlternative, example);
    assert.equal(check('“I cannotgo,” he said.').status, 'different');
    const punctuation = '  ... ? !\u00a0';
    assert.equal(compareWrittenTranslation(punctuation, [{ ...example, text: punctuation }], 'en', detail).status, 'empty');
  }
});

test('a cached reference tracks its text and the selected language across calls', () => {
  const example: TranslationAlternative = { text: "I'm here.", tense: 'present-simple', explanation: 'Example' };
  assert.equal(compareWrittenTranslation('I am here', [example], 'en', 'verdict').status, 'matched');
  assert.equal(compareWrittenTranslation('I am here', [example], 'fr', 'verdict').status, 'different');
  example.text = 'Je suis là.';
  assert.equal(compareWrittenTranslation("I'm here.", [example], 'fr', 'verdict').status, 'different');
  assert.equal(compareWrittenTranslation('Je suis là.', [example], 'fr', 'verdict').matchedAlternative, example);
});

test('precomposed Latin text and segmented Unicode drafts agree without splitting emoji or line breaks', () => {
  const example: TranslationAlternative = { text: 'L’œuvre est déjà là.', tense: 'fr-present', explanation: 'Example' };
  const draft = "L'ŒUVRE\r\nEST DÉJÀ LÀ".normalize('NFD');
  assert.equal(compareWrittenTranslation(draft, [example], 'fr', 'verdict').matchedAlternative, example);
  const extra = compareWrittenTranslation(draft + '👩🏿‍🍳', [example], 'fr');
  assert.ok(extra.segments.some(segment => segment.text === '\r\n'));
  assert.deepEqual(extra.segments.filter(segment => segment.different).map(segment => segment.text), ['👩🏿‍🍳']);
});

test('practice and restore keep unlisted drafts neutral while detailed comparison still supplies an alignment', () => {
  const sentence = SENTENCES[0]!;
  const create = () => createSentenceWrittenPractice({
    identity: { sessionId: 'session', exerciseId: 'exercise', generation: 1 }, sentence, userId: 'learner',
  });
  const draft = 'He buy bread every morning.';
  const original = create();
  original.edit(draft);
  original.finalize();
  const restored = create();
  assert.ok(restored.restoreWrittenPractice(original.snapshotWrittenPractice()));
  for (const practice of [original, restored]) {
    const result = practice.getSnapshot().result!;
    assert.equal(result.status, 'different');
    assert.equal(result.closestAlternative, undefined);
    assert.deepEqual(result.segments, [{ text: draft, different: false, gap: false }]);
  }
  const detailed = compareWrittenTranslation(draft, sentence.alternatives);
  assert.ok(detailed.closestAlternative);
  assert.ok(detailed.segments.some(segment => segment.different));
});
