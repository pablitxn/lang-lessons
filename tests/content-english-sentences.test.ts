import assert from 'node:assert/strict';
import test from 'node:test';
import { SENTENCES } from '../src/content/sentences';
import { getSentenceExplanationDetails } from '../src/content/sentence-explanations';
import { TENSE_GUIDE, VERB_TENSE_GUIDE } from '../src/content/tense-guide';
import { compareWrittenTranslation } from '../src/features/sentences/written-comparison';

test('English practice recognizes compatible subjects, word orders and regional variants locally', () => {
  const cases = [
    ['sentence-pc-trench', 'You are digging a trench now.', 'present-continuous'],
    ['sentence-pc-negative', "She's not coming home now.", 'present-continuous'],
    ['sentence-pc-question', 'Why are you building a bridge here?', 'present-continuous'],
    ['sentence-pp-question', 'How many boxes have you built so far?', 'present-perfect'],
    ['sentence-ppc-negotiation', 'You have been dealing with intermediaries for weeks.', 'present-perfect-continuous'],
    ['sentence-past-continuous-drawing', 'She was drawing a tree when you called.', 'past-continuous'],
    ['sentence-past-continuous-negotiation', 'You were negotiating the contract at three yesterday.', 'past-continuous'],
    ['sentence-past-continuous-negative', 'He was not sleeping when you arrived.', 'past-continuous'],
    ['sentence-past-perfect-homework', 'She had already finished her homework when you called.', 'past-perfect'],
    ['sentence-past-perfect-negative', 'He had not eaten anything when you arrived.', 'past-perfect'],
    ['sentence-past-perfect-continuous-waiting', 'She had been waiting for an hour when the bus arrived.', 'past-perfect-continuous'],
    ['sentence-past-perfect-continuous-trench', 'You had been digging the trench for two hours when the inspector arrived.', 'past-perfect-continuous'],
    ['sentence-past-perfect-continuous-negative', 'He had not been sleeping well before the holiday.', 'past-perfect-continuous'],
    ['sentence-past-perfect-continuous-question', 'How long had you been working there when the factory closed?', 'past-perfect-continuous'],
    ['sentence-ps-bread', 'Every morning he buys bread.', 'present-simple'],
    ['sentence-past-simple-work', 'I worked from home yesterday.', 'past-simple'],
    ['sentence-expand-pc-children-laughing', 'Why are the kids laughing now?', 'present-continuous'],
    ['sentence-future-simple-satellite', 'The satellite will send the images tomorrow.', 'future-simple'],
    ['sentence-future-going-to-bookshop', 'Our neighbor is going to open a bookstore next month.', 'future-going-to'],
    ['sentence-future-going-to-panels', 'Where are the neighbors going to install the solar panels?', 'future-going-to'],
    ['sentence-future-continuous-playground', 'This time tomorrow, the children will be playing in the yard.', 'future-continuous'],
  ] as const;
  for (const [id, text, tense] of cases) {
    const sentence = SENTENCES.find(item => item.id === id)!;
    const result = compareWrittenTranslation(text, sentence.alternatives);
    assert.equal(result.status, 'matched', text);
    assert.equal(result.matchedAlternative?.tense, tense, text);
    assert.ok(getSentenceExplanationDetails(sentence, result.matchedAlternative!)?.context.length, text);
  }
});

test('subject variants preserve agreement, explicit pronouns and polarity', () => {
  for (const [id, draft] of [
    ['sentence-pc-trench', 'You is digging a trench now.'],
    ['sentence-pc-negative', 'She is coming home now.'],
    ['sentence-ps-bread', 'Every morning she buys bread.'],
    ['sentence-past-continuous-drawing', 'She were drawing a tree when you called.'],
    ['sentence-past-perfect-homework', 'She had already finish her homework when you called.'],
  ] as const) {
    const sentence = SENTENCES.find(item => item.id === id)!;
    assert.equal(compareWrittenTranslation(draft, sentence.alternatives).status, 'different', draft);
  }
});

test('the packing explanation follows the order of the matched clauses', () => {
  const sentence = SENTENCES.find(item => item.id === 'sentence-expand-past-continuous-while-rain')!;
  const match = compareWrittenTranslation('We were packing our luggage while it was raining.', sentence.alternatives);
  assert.match(match.matchedAlternative!.explanation, /^subject \+ were .*while \+ weather subject \+ was/u);
});

test('the English guides and exercise feedback distinguish questions about the subject', () => {
  for (const tense of ['present-simple', 'past-simple', 'future-simple'] as const) {
    for (const guide of [TENSE_GUIDE, VERB_TENSE_GUIDE]) {
      assert.match(guide.find(item => item.tense === tense)!.guidance, /subject questions/iu);
    }
  }
  for (const sentence of SENTENCES.filter(item => item.spanish.startsWith('¿Quién '))) {
    for (const alternative of sentence.alternatives) {
      const { notes } = getSentenceExplanationDetails(sentence, alternative)!;
      assert.match(notes.join(' '), /lugar del sujeto/u, alternative.text);
      assert.doesNotMatch(notes.join(' '), /auxiliar va antes del sujeto/u, alternative.text);
    }
  }
});
