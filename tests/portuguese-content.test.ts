import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ledger from '../content/en-wp-03/asset-ledger.json';
import counterparts from '../content/pt/french-parity.json';
import authored from '../content/pt/verbs.json';
import { getFormExamples, PORTUGUESE_TENSES, PORTUGUESE_VERB_FORMS, type PortugueseTense, type SentenceEntry } from '../src/contracts';
import { FRENCH_SENTENCES, FRENCH_VERBS, PORTUGUESE_VERBS, PORTUGUESE_VERB_PHOTOS, PORTUGUESE_SENTENCES, photosForVerb, pickNextVerb } from '../src/content';
import { getSentenceExplanationDetails } from '../src/content/sentence-explanations';
import { getTenseGuide, getVerbTenseGuide } from '../src/content/tense-guide';
import { portugueseHints } from '../src/content/translation-hints-pt';
import { findResources } from '../src/content/resources/library';
import { library } from '../src/content/resources/pt';
import { portugueseEntry, portugueseGloss, portugueseGlossaryEntries } from '../src/features/sentences/portuguese-glossary';
import { sentenceWords } from '../src/features/sentences/sentence-words';
import { compareWrittenTranslation } from '../src/features/sentences/written-comparison';
import { getPictureDictionaryEntry } from '../src/features/verbs/dictionary';
import { referenceTenses } from '../src/voice/tense-context';

test('Brazilian verb cards have distinct local definitions, three pronunciation guides and complete present forms', () => {
  assert.equal(PORTUGUESE_VERBS.length, 110);
  assert.equal(new Set(PORTUGUESE_VERBS.map(verb => verb.lemma)).size, 110);
  const examples = new Set<string>();
  for (const [index, verb] of PORTUGUESE_VERBS.entries()) {
    assert.equal(verb.language, 'pt');
    assert.match(verb.id, /^pt-[a-z]+$/u);
    assert.deepEqual(Object.keys(verb.forms), PORTUGUESE_VERB_FORMS);
    assert.equal(verb.presentConjugation.length, 6);
    assert.equal(verb.presentConjugation[0]!.form, verb.forms.present.accepted[0]);
    assert.ok(verb.presentConjugation.some(row => row.pronoun.includes('você') && row.pronoun.includes('a gente')));
    assert.ok(verb.spanishMeanings.length && verb.notes.length);
    assert.deepEqual(Object.keys(authored.verbs[index]!.tenseExamples), PORTUGUESE_TENSES);
    assert.deepEqual(verb.tenseExamples?.map(example => example.tense), PORTUGUESE_TENSES);
    for (const example of verb.tenseExamples!) {
      assert.ok(example.text && example.translation && example.translation !== example.text, verb.id);
      assert.ok(!examples.has(example.text), example.text);
      examples.add(example.text);
      if (example.family) assert.deepEqual(getFormExamples(verb, example.family), [example.text]);
    }
    for (const form of PORTUGUESE_VERB_FORMS) {
      const field = verb.forms[form];
      assert.ok(field.accepted.length && field.spanishSoundGuide.length > 12);
      assert.equal(field.ipa.match(/\/[^/]+\//gu)?.length, field.accepted.length);
      assert.ok(verb.examples[form].some(text => sentenceWords(text).some(word => field.accepted.includes(word.value))), verb.id);
    }
    const entry = getPictureDictionaryEntry(verb.id)!;
    assert.equal(entry.lemma, verb.lemma);
    const definition = entry.senses[0]!.definition;
    assert.equal(definition.text, verb.definition);
    assert.equal(definition.source.contentHash, 'sha256:' + createHash('sha256').update(JSON.stringify(authored.verbs[index])).digest('hex'));
    assert.equal(entry.pronunciations[0]!.notation.text, verb.forms.infinitive.ipa);
    assert.ok(entry.senses[0]!.examples[0]!.text);
  }
  assert.equal(examples.size, PORTUGUESE_VERBS.length * PORTUGUESE_TENSES.length);
  assert.equal(getPictureDictionaryEntry('pt-etre'), null);
});

test('Portuguese image practice draws three real, distinct and traceable local cues for each verb', () => {
  const sources = new Map(ledger.assets.map(photo => [photo.asset_id, photo]));
  const checked = new Set<string>();
  assert.equal(PORTUGUESE_VERB_PHOTOS.length, PORTUGUESE_VERBS.length * 3);
  assert.equal(new Set(PORTUGUESE_VERB_PHOTOS.map(photo => photo.asset_id)).size, PORTUGUESE_VERB_PHOTOS.length);
  for (const [i, verb] of PORTUGUESE_VERBS.entries()) {
    const pictures = photosForVerb(verb.id);
    assert.equal(new Set(pictures.map(photo => photo.sha256)).size, 3);
    assert.equal(pictures[0]!.alt, verb.image.alt);
    const answers = PORTUGUESE_VERB_FORMS.flatMap(form => verb.forms[form].accepted);
    for (const [j, photo] of pictures.entries()) {
      assert.ok('tooltip_pt' in photo);
      const source = sources.get(photo.source_asset_id)!;
      for (const key of ['src', 'creator', 'license_url', 'source_url', 'nonvisual_cue_es', 'attribution', 'sha256'] as const) {
        assert.equal(photo[key], source[key]);
      }
      assert.ok(photo.alt.includes(source.nonvisual_cue_es) && photo.context_es.length > 20);
      assert.ok(photo.tooltip_pt.length > 12 && !sentenceWords(photo.tooltip_pt).some(word => answers.includes(word.value)), verb.id);
      if (!checked.has(photo.src)) {
        const bytes = readFileSync(new URL('../public' + photo.src, import.meta.url));
        assert.equal(createHash('sha256').update(bytes).digest('hex'), photo.sha256);
        checked.add(photo.src);
      }
      const picked = pickNextVerb(undefined, () => (i + 0.5) / PORTUGUESE_VERBS.length, () => (j + 0.5) / 3, 'pt');
      assert.equal(picked.id, verb.id);
      assert.equal(picked.image.src, photo.src);
    }
  }
  assert.equal(checked.size, 75);
});

const parallelTenses: Record<string, PortugueseTense> = {
  'fr-present': 'pt-presente', 'fr-passe-compose': 'pt-perfeito', 'fr-imparfait': 'pt-imperfeito',
  'fr-passe-recent': 'pt-recente', 'fr-plus-que-parfait': 'pt-mais-que-perfeito',
  'fr-futur-proche': 'pt-futuro-proximo', 'fr-futur-simple': 'pt-futuro', 'fr-futur-anterieur': 'pt-futuro-composto',
  'fr-conditionnel-present': 'pt-condicional',
};

test('every French verb concept and Spanish translation task has a Brazilian counterpart at the same difficulty', () => {
  assert.deepEqual(Object.keys(counterparts).sort(), FRENCH_VERBS.map(verb => verb.id).sort());
  const ids = new Set<string>(PORTUGUESE_VERBS.map(verb => verb.id));
  for (const [source, translations] of Object.entries(counterparts)) {
    assert.ok(translations.length && translations.every(id => ids.has(id)), source);
  }
  const translations = new Map(PORTUGUESE_SENTENCES.map(entry => [entry.spanish, entry]));
  assert.equal(translations.size, PORTUGUESE_SENTENCES.length);
  for (const source of FRENCH_SENTENCES) {
    const target = translations.get(source.spanish);
    assert.ok(target, source.id);
    assert.deepEqual(target.difficulty, source.difficulty, source.id);
    assert.equal(target.alternatives[0]!.tense, parallelTenses[source.alternatives[0]!.tense], source.id);
  }
});

test('all 13 Brazilian constructions cover the full grammar and vocabulary matrix with independent prompts and hints', () => {
  assert.deepEqual(getTenseGuide('pt').map(row => row.tense), PORTUGUESE_TENSES);
  assert.deepEqual(getVerbTenseGuide('pt').map(row => row.tense), PORTUGUESE_TENSES);
  assert.equal(PORTUGUESE_SENTENCES.length, 234 + FRENCH_SENTENCES.length);
  assert.equal(portugueseHints.size, PORTUGUESE_SENTENCES.length);
  const primary = (sentence: SentenceEntry) => sentence.alternatives[0]!.tense;
  for (const tense of PORTUGUESE_TENSES) for (const grammar of [1, 2, 3]) for (const vocabulary of [1, 2, 3]) {
    const items = PORTUGUESE_SENTENCES.filter(sentence => primary(sentence) === tense
      && sentence.difficulty.grammar === grammar && sentence.difficulty.vocabulary === vocabulary);
    const expected = Object.values(parallelTenses).includes(tense) ? 4 : 2;
    assert.equal(new Set(items.map(item => item.spanish)).size, expected, `${tense} g${grammar} v${vocabulary}`);
  }
  const terms = new Set();
  for (const sentence of PORTUGUESE_SENTENCES) {
    assert.equal(sentence.language, 'pt');
    assert.ok(sentence.alternatives.length >= 2 && sentence.explanationRubric.usage);
    assert.equal(new Set(sentence.alternatives.map(example => example.text)).size, sentence.alternatives.length);
    const hint = portugueseHints.get(sentence.id)!.hint;
    assert.ok(hint.length > 12);
    for (const answer of sentence.alternatives) {
      assert.ok(answer.explanation.length >= 30 && !hint.includes(answer.text));
      const result = compareWrittenTranslation(answer.text.normalize('NFD').toUpperCase(), sentence.alternatives, 'pt', 'verdict');
      assert.equal(result.status, 'matched', answer.text);
      assert.equal(result.matchedAlternative?.tense, answer.tense);
      assert.deepEqual(referenceTenses(sentence, answer.text), [answer.tense]);
      assert.ok(portugueseGlossaryEntries(answer.text).every(item => item.meaning));
      for (const { start, text, value } of sentenceWords(answer.text)) {
        terms.add(value);
        const entry = portugueseEntry(text, answer.text, start);
        assert.ok(entry && portugueseGloss(answer.text, start)?.meaning, text);
        assert.ok(entry.senses.every(sense => sense.spanish && sense.definition && sense.example), text);
      }
    }
  }
  assert.ok(terms.size >= 1100);
});

test('the accepted formulation drives the explanation, including courtesy and ongoing past actions', () => {
  const cases = [
    ['Yo quisiera un café, por favor.', 'Queria um café, por favor.', 'pt-imperfeito', 'cortesía'],
    ['Yo quisiera un café, por favor.', 'Gostaria de um café, por favor.', 'pt-condicional', 'Gostaria'],
    ['¿Por qué están llorando los niños ahora?', 'Por que as crianças estão chorando agora?', 'pt-progressivo', 'gerundio'],
    ['¿Quién cuidará al gato mientras estamos fuera?', 'Quem vai cuidar do gato enquanto estivermos fora?', 'pt-futuro-proximo', 'vai cuidar'],
    ['No estoy viendo la tele.', 'Não estou assistindo à televisão.', 'pt-progressivo', 'Assistindo'],
    ['Leí el libro que me diste.', 'Li o livro que tu me deste.', 'pt-perfeito', 'deste'],
    ['Ya habíamos comprado los pasajes.', 'Nós já havíamos comprado as passagens.', 'pt-mais-que-perfeito', 'Havíamos'],
    ['Vamos a viajar en tren.', 'A gente vai viajar de trem.', 'pt-futuro-proximo', 'vai en singular'],
    ['Quiero que vengas.', 'Quero que tu venhas.', 'pt-subjuntivo-presente', 'Venhas'],
    ['Cuando yo tengo hambre, hago una tortilla.', 'Quando estou com fome, faço uma omelete.', 'pt-presente', 'Estou com fome'],
  ] as const;
  for (const [source, text, tense, keyword] of cases) {
    const sentence = PORTUGUESE_SENTENCES.find(item => item.spanish === source)!;
    const match = compareWrittenTranslation(text, sentence.alternatives, 'pt', 'verdict').matchedAlternative!;
    assert.equal(match.tense, tense);
    assert.ok(getSentenceExplanationDetails(sentence, match)?.text.includes(keyword));
  }
  const action = PORTUGUESE_SENTENCES.find(item => item.spanish === '¿Qué estabais haciendo cuando se apagó la luz?')!;
  const formula = (index: number) => getSentenceExplanationDetails(action, action.alternatives[index]!)?.formula;
  assert.deepEqual(formula(0), ['estar en imperfecto', 'gerundio']);
  assert.ok(!formula(1)?.includes('gerundio'));
});

test('Portuguese lookup follows the selected occurrence and searches both the conjugations and the Spanish index', () => {
  const sentence = 'Quando o vir, ele vai vir comigo.';
  assert.equal(portugueseEntry('vir', sentence, sentence.indexOf('vir'))?.lemma, 'ver');
  assert.equal(portugueseEntry('vir', sentence, sentence.lastIndexOf('vir'))?.lemma, 'vir');
  assert.equal(portugueseGloss('A gente vai de trem.', 2)?.expression?.text, 'A gente');
  assert.equal(portugueseGloss('A, gente.', 3)?.expression, undefined);
  assert.equal(portugueseEntry('desconhecidíssimo'), undefined);
  assert.match(portugueseEntry('for', 'Quando a ponte for inaugurada.', 15)!.senses[0]!.definition, /voz passiva/);
  assert.match(portugueseEntry('tinha', 'Ela tinha nos enviado.', 4)!.senses[0]!.definition, /tempo composto/);
  assert.doesNotMatch(portugueseEntry('tinha', 'Eu tinha tempo.', 3)!.senses[0]!.definition, /tempo composto/);
  assert.equal(portugueseGloss('Teremos verificado.', 0)?.meaning, 'habremos');
  for (const [text, word, lemma, kind] of [
    ['Quando vir ele, me avise.', 'vir', 'ver', 'verbo'],
    ['O que vai fazer quando o vir?', 'o', 'o', 'pronome'],
    ['Foi ela que abriu a porta.', 'Foi', 'ser', 'verbo'],
    ['Não foi aprovado.', 'foi', 'ser', 'verbo'],
    ['Ela foi embora.', 'foi', 'ir', 'verbo'],
    ['Tinham jantado.', 'jantado', 'jantar', 'verbo'],
    ['Feito o jantar.', 'jantar', 'jantar', 'substantivo masculino'],
    ['A técnica explicou.', 'técnica', 'técnica', 'substantivo feminino'],
    ['Há assistência técnica?', 'técnica', 'técnico', 'adjetivo'],
    ['Ir a pé.', 'a', 'a', 'preposição'],
    ['A proposta nos permitiu avançar.', 'nos', 'nos', 'pronome'],
    ['Nos domingos de verão.', 'Nos', 'no', 'contração'],
    ['Ela se esqueceu.', 'se', 'se', 'pronome'],
    ['Quando a ponte for inaugurada.', 'for', 'ser', 'verbo'],
    ['Quando você for ao mercado.', 'for', 'ir', 'verbo'],
    ['Nós deveremos revisar.', 'deveremos', 'dever', 'verbo'],
    ['Fiz o dever de casa.', 'dever', 'dever', 'substantivo masculino'],
    ['Não garantia a recuperação.', 'garantia', 'garantir', 'verbo'],
    ['As chaves, eu as coloquei aqui.', 'as', 'as', 'pronome'],
    ['Quando eu terminar de jantar.', 'jantar', 'jantar', 'verbo'],
  ] as const) {
    const entry = portugueseEntry(word, text, text.lastIndexOf(word));
    assert.deepEqual([entry?.lemma, entry?.kind], [lemma, kind], text);
  }
  for (const [query, expected] of [['voce esta', 'pt-estar'], ['a gente faz', 'pt-fazer'],
    ['voces tem', 'pt-ter'], ['tinha saído', 'pt-mais-que-perfeito'], ['gerundio', 'pt-gerund'],
    ['presente continuo', 'pt-progressivo'], ['sujeto', 'pt-subject']] as const) {
    assert.equal(findResources(library, 'verbs', query)[0]?.id, expected, query);
  }
});
