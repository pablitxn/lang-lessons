import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ENGLISH_TENSES, FRENCH_TENSES, FRENCH_VERB_FORMS, VERB_IDS } from '../src/contracts';
import { ALL_VERBS, ALL_SENTENCES, PORTUGUESE_VERBS, PORTUGUESE_SENTENCES, FRENCH_VERBS, FRENCH_SENTENCES, FRENCH_VERB_PHOTOS, VERBS, SENTENCES, verbsForLanguage, sentencesForLanguage, photosForLanguage, pickNextVerb } from '../src/content';
import { getTenseGuide, getVerbTenseGuide } from '../src/content/tense-guide';
import { compareWrittenTranslation } from '../src/features/sentences/written-comparison';
import { getPictureDictionaryEntry } from '../src/features/verbs/dictionary';
import frenchDictionary from '../src/features/verbs/dictionary/french.snapshot.json';
import englishLedger from '../content/en-wp-03/asset-ledger.json';

test('French curriculum has 100 distinct verbs across all three groups and complete French paradigms', () => {
  assert.equal(FRENCH_VERBS.length, 100);
  assert.deepEqual(new Set(frenchDictionary.entries.map(entry => entry.content.partOfSpeech)),
    new Set(['primer', 'segundo', 'tercer'].map(group => `Verbo francés · ${group} grupo`)));
  assert.equal(new Set(FRENCH_VERBS.map(verb => verb.id)).size, FRENCH_VERBS.length);
  assert.equal(new Set(FRENCH_VERBS.map(verb => verb.lemma)).size, FRENCH_VERBS.length);
  assert.equal(ALL_VERBS.length, VERBS.length + FRENCH_VERBS.length + PORTUGUESE_VERBS.length);
  assert.deepEqual(VERBS.map(verb => verb.id), [...VERB_IDS]);
  assert.equal(verbsForLanguage(), VERBS);
  assert.equal(verbsForLanguage('fr'), FRENCH_VERBS);
  for (const verb of FRENCH_VERBS) {
    assert.match(verb.id, /^fr-[a-z]+$/u);
    assert.equal(verb.language, 'fr');
    assert.deepEqual(Object.keys(verb.forms), [...FRENCH_VERB_FORMS]);
    assert.equal(verb.presentConjugation.length, 6);
    assert.equal(verb.forms.present.accepted[0], verb.presentConjugation[0]!.form);
    assert.ok(verb.spanishMeanings.length);
    assert.deepEqual(verb.tenseExamples?.map(example => example.tense), FRENCH_TENSES.slice(0, 6));
    for (const form of FRENCH_VERB_FORMS) {
      assert.ok(verb.forms[form].accepted.length);
      assert.match(verb.forms[form].ipa, /^\/.+\/$/u);
      assert.ok(verb.forms[form].spanishSoundGuide.length > 5);
      assert.ok(verb.examples[form][0]);
    }
    const example = verb.examples.participle[0]!;
    const auxiliary = verb.auxiliary.includes('être') ? /^Je suis /u : /^(?:J’ai|.+ a) /u;
    assert.match(example, auxiliary, verb.id);
    assert.ok(example.split(/[ .]/u).includes(verb.forms.participle.accepted[0]!), verb.id);
  }
  assert.deepEqual(FRENCH_VERBS.find(verb => verb.id === 'fr-etre')!.forms.participle.accepted, ['été']);
  assert.match(FRENCH_VERBS.find(verb => verb.id === 'fr-etre')!.examples.participle[0]!, /^J’ai été/u);
  assert.equal(FRENCH_VERBS.find(verb => verb.id === 'fr-sortir')!.auxiliary, 'avoir / être');
  assert.ok(FRENCH_VERBS.find(verb => verb.id === 'fr-connaitre')!.forms.infinitive.accepted.includes('connaitre'));
});

test('French tenses cover every independent difficulty pair without leaking into English', () => {
  assert.equal(sentencesForLanguage(), SENTENCES);
  assert.equal(sentencesForLanguage('fr'), FRENCH_SENTENCES);
  assert.equal(FRENCH_SENTENCES.length, 162);
  assert.equal(ALL_SENTENCES.length, SENTENCES.length + FRENCH_SENTENCES.length + PORTUGUESE_SENTENCES.length);
  assert.equal(new Set(ALL_SENTENCES.map(sentence => sentence.id)).size, ALL_SENTENCES.length);
  for (const tense of FRENCH_TENSES) for (const grammar of [1, 2, 3]) for (const vocabulary of [1, 2, 3]) {
    const candidates = FRENCH_SENTENCES.filter(sentence => sentence.difficulty.grammar === grammar && sentence.difficulty.vocabulary === vocabulary && sentence.alternatives.some(alternative => alternative.tense === tense));
    assert.ok(new Set(candidates.map(sentence => sentence.spanish)).size >= 2, `${tense} grammar ${grammar} vocabulary ${vocabulary}`);
    for (const sentence of candidates) {
      assert.equal(sentence.language, 'fr');
      assert.match(sentence.id, /^fr-/u);
      assert.ok(sentence.spanish && sentence.hintSeeds.length && sentence.explanationRubric.usage);
      assert.ok(sentence.alternatives.every(alternative => alternative.explanation.length > 30));
      const answers = new Set(sentence.alternatives.map(alternative => alternative.text));
      assert.equal(answers.size, sentence.alternatives.length, sentence.id);
      if (sentence.spanish.startsWith('¿')) assert.ok(answers.size >= 2, sentence.id);
    }
  }
  assert.deepEqual(getTenseGuide('fr').map(item => item.tense), [...FRENCH_TENSES]);
  assert.deepEqual(getTenseGuide().map(item => item.tense), [...ENGLISH_TENSES]);
  assert.deepEqual(getVerbTenseGuide('fr').map(item => item.tense), [...FRENCH_TENSES]);
});

test('French written practice recognizes inversion, est-ce que, gender and rectified spelling variants', () => {
  const examples = [
    ['fr-sentence-present-g2-v2', 'Recevez-vous le courrier ici ?'],
    ['fr-sentence-present-g2-v3', 'Est-ce que vous savez comment fonctionne cette procédure ?'],
    ['fr-sentence-imparfait-g2-v2', 'Receviez-vous beaucoup de clients le lundi ?'],
    ['fr-sentence-futur-proche-g2-v2', 'Allez-vous recevoir le colis demain ?'],
    ['fr-sentence-futur-simple-g2-v2', 'Est-ce que vous prendrez le train de huit heures ?'],
    ['fr-sentence-futur-simple-exp-g3-v1', 'Qui gardera le chat pendant que nous serons absentes ?'],
    ['fr-sentence-conditionnel-present-g2-v2', 'Est-ce que vous viendriez avec nous ?'],
    ['fr-sentence-conditionnel-present-exp-g3-v1', "Me passerais-tu le sel, s'il te plaît ?"],
    ['fr-sentence-conditionnel-present-exp-g3-v1', "Tu me passerais le sel, s'il te plait ?"],
    ['fr-sentence-passe-recent-exp-g3-v2', "Pourquoi est-ce qu'on vient de fermer la gare ?"],
    ['fr-sentence-passe-recent-exp-g3-v2', 'Pourquoi viennent-elles de fermer la gare ?'],
    ['fr-sentence-passe-recent-exp-g3-v2', 'Pourquoi venez-vous de fermer la gare ?'],
    ['fr-sentence-futur-simple-g1-v3', 'Je connaitrai les résultats la semaine prochaine.'],
    ['fr-sentence-conditionnel-present-g1-v3', 'Je voudrais connaitre les conditions avant de décider.'],
  ] as const;
  for (const [id, text] of examples) {
    const sentence = FRENCH_SENTENCES.find(item => item.id === id)!;
    const result = compareWrittenTranslation(text, sentence.alternatives);
    assert.equal(result.status, 'matched', text);
    assert.equal(result.matchedAlternative?.tense, sentence.alternatives[0]!.tense, text);
  }
  const request = FRENCH_SENTENCES.find(item => item.id === 'fr-sentence-conditionnel-present-g1-v3')!;
  assert.equal(compareWrittenTranslation('Je voudrais connaitre les conditions avant de decider.', request.alternatives).status, 'different');
});

test('French image collection preserves source provenance, local bytes and contextual mapping', () => {
  assert.equal(photosForLanguage('fr'), FRENCH_VERB_PHOTOS);
  assert.equal(FRENCH_VERB_PHOTOS.length, FRENCH_VERBS.length * 3);
  assert.equal(new Set(FRENCH_VERB_PHOTOS.map(photo => photo.asset_id)).size, FRENCH_VERB_PHOTOS.length);
  for (const verb of FRENCH_VERBS) {
    const photos = FRENCH_VERB_PHOTOS.filter(photo => photo.verbId === verb.id);
    assert.equal(new Set(photos.map(photo => photo.sha256)).size, 3, verb.id);
  }
  for (const photo of FRENCH_VERB_PHOTOS) {
    const source = englishLedger.assets.find(asset => asset.asset_id === photo.source_asset_id)!;
    assert.ok(source);
    for (const key of ['src', 'source_url', 'license_url', 'creator', 'sha256', 'attribution', 'transformations'] as const) assert.equal(photo[key], source[key]);
    const bytes = readFileSync(new URL(`../public${photo.src}`, import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), photo.sha256);
    assert.ok(photo.context_es.length > 20 && photo.tooltip_es.length > 10);
  }
  for (const verb of FRENCH_VERBS) assert.equal(verb.image.alt, FRENCH_VERB_PHOTOS.find(photo => photo.verbId === verb.id)!.alt);
  for (const [n, verb] of FRENCH_VERBS.entries()) {
    const picked = pickNextVerb(undefined, () => (n + 0.5) / FRENCH_VERBS.length, () => 0, 'fr');
    assert.equal(picked.id, verb.id);
    assert.ok(picked.image.src.startsWith('/images/verbs/'));
  }
});

test('French dictionary is local, attributed, revision pinned and distinguishes original examples', () => {
  assert.deepEqual(frenchDictionary.entries.map(entry => entry.id), FRENCH_VERBS.map(verb => verb.id));
  for (const [index, verb] of FRENCH_VERBS.entries()) {
    const entry = frenchDictionary.entries[index]!;
    const resolved = getPictureDictionaryEntry(entry.id)!;
    assert.ok(resolved);
    assert.equal(resolved.lemma, verb.lemma);
    assert.equal(resolved.pronunciations[0]!.notation.text, verb.forms.infinitive.ipa);
    assert.equal(entry.contentHash, `sha256:${createHash('sha256').update(JSON.stringify(entry.content)).digest('hex')}`);
    assert.ok(entry.sourceUrl.includes(`oldid=${entry.revision}`));
    assert.equal(resolved.senses[0]!.definition.source.license, 'CC BY-SA 4.0');
    assert.equal(resolved.senses[0]!.definition.source.retrievedOn, entry.retrievedOn);
    assert.equal(resolved.senses[0]!.examples[0]!.source.snapshotId, `lang-lessons-fr-curriculum-${entry.retrievedOn}`);
    assert.match(resolved.senses[0]!.examples[0]!.source.attribution, /original/u);
    assert.notEqual(resolved.senses[0]!.examples[0]!.source.url, resolved.senses[0]!.definition.source.url);
    assert.equal(resolved.pronunciations.length, 1);
  }
  assert.equal(getPictureDictionaryEntry('fr-not-in-curriculum'), null);
  assert.equal(getPictureDictionaryEntry('be')!.lemma, 'be');
});
