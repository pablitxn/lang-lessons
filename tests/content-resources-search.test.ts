import assert from 'node:assert/strict';
import test from 'node:test';
import { library as english } from '../src/content/resources/en';
import { library as french } from '../src/content/resources/fr';
import { findResources, type Library } from '../src/content/resources/library';

function expectFirst(library: Library, query: string, id: string) {
  assert.equal(findResources(library, 'terms', query)[0]?.id, id, library.language + ' · ' + query);
}

for (const library of [english, french]) {
  test(library.language + ' search prioritizes exact titles, accepted forms and Spanish meanings across sections', () => {
    for (const entry of library.resources) {
      expectFirst(library, entry.title, entry.id);
      if (entry.section !== 'verbs') continue;
      const forms = Object.values(entry.verb.forms).flatMap(form => form.accepted);
      for (const query of [...entry.verb.spanishMeanings, ...forms]) expectFirst(library, query, entry.id);
    }
  });

  test(library.language + ' search finds the source verb for every example displayed in its article', () => {
    for (const entry of library.resources) {
      if (entry.section !== 'verbs') continue;
      const forms = Object.values(entry.verb.examples).flat();
      const tenses = (entry.verb.tenseExamples ?? []).map(example => example.text);
      for (const example of [...forms, ...tenses]) {
        assert.ok(findResources(library, 'tenses', example).includes(entry), example);
      }
    }
  });
}

test('Spanish tense names outrank incidental mentions in other articles', () => {
  for (const [query, id] of [
    ['pasado simple', 'past-simple'], ['pasado perfecto', 'past-perfect'],
    ['futuro simple', 'future-simple'], ['futuro continuo', 'future-continuous'],
    ['¿Presente   perfecto continuo?', 'present-perfect-continuous'],
  ] as const) expectFirst(english, query, id);
  for (const [query, id] of [
    ['futuro simple', 'fr-futur-simple'], ['futuro proximo', 'fr-futur-proche'],
    ['condicional presente', 'fr-conditionnel-present'], ['pasado compuesto', 'fr-passe-compose'],
  ] as const) expectFirst(french, query, id);
});

test('French search accepts the whole conjugation row, individual pronouns and elision', () => {
  for (const entry of french.resources) {
    if (entry.section !== 'verbs' || entry.verb.language !== 'fr') continue;
    for (const { pronoun, form } of entry.verb.presentConjugation) {
      expectFirst(french, form, entry.id);
      for (const subject of new Set([pronoun, ...pronoun.split(' / ')])) {
        const phrase = subject === 'je' && ['ai', 'écris', 'offre', 'ouvre'].includes(form)
          ? 'j’' + form : subject + ' ' + form;
        expectFirst(french, phrase, entry.id);
      }
    }
  }
  for (const [query, id] of [
    ['j’ai', 'fr-avoir'], ["j'ai", 'fr-avoir'], ['JʼÉCRIS', 'fr-ecrire'], ["J'ouvre.", 'fr-ouvrir'],
    ['je puis', 'fr-pouvoir'], ['VOUS E\u0302TES ?', 'fr-etre'], ['nous recevons', 'fr-recevoir'],
    ['DÛ', 'fr-devoir'], ['il recoit', 'fr-recevoir'], ['«Plus‑que‑parfait»', 'fr-plus-que-parfait'],
  ] as const) expectFirst(french, query, id);
});

test('English search recognizes additional forms in the guide and examples without accepting made-up past forms', () => {
  for (const [query, id] of [
    ['am', 'be'], ['is', 'be'], ['are', 'be'], ['does', 'do'], ['buys', 'buy'], ['builds', 'build'],
    ['catches', 'catch'], ['dreaming', 'dream'], ['cutting', 'cut'], ['choosing', 'choose'],
    ['He buys bread every morning!', 'buy'], ['«Future simple — will»', 'future-simple'],
  ] as const) expectFirst(english, query, id);
  assert.deepEqual(findResources(english, 'verbs', 'buyed'), []);
  assert.deepEqual(findResources(english, 'verbs', '?!'), []);
});
