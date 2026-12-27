import assert from 'node:assert/strict';
import test from 'node:test';
import { FRENCH_SENTENCES } from '../src/content/sentences-fr';
import { frenchFeedback } from '../src/features/sentences/french-feedback';
import { frenchGloss, frenchGlossaryEntries, frenchGlossaryTerms } from '../src/features/sentences/french-glossary';
import { frenchEntry } from '../src/features/sentences/french-dictionary';
import dictionary from '../content/fr/sentence-dictionary.json' with { type: 'json' };
import glossary from '../content/fr/sentence-glossary.json' with { type: 'json' };
import sentenceHints from '../content/fr/sentence-hints.json' with { type: 'json' };
import { compareWrittenTranslation } from '../src/features/sentences/written-comparison';
import { createSentenceWrittenPractice } from '../src/features/sentences/written-practice';

const restaurant = FRENCH_SENTENCES.find(sentence => sentence.id === 'fr-sentence-conditionnel-present-exp-g1-v1')!;

test('A partial recent event keeps its subject and does not grade an unfinished thought', () => {
  const prompt = FRENCH_SENTENCES.find(sentence => sentence.spanish === 'El bebé acaba de despertarse.')!;
  const start = frenchFeedback(prompt, 'le bébé est');
  assert.equal(start.resolved, false);
  assert.deepEqual(start.notes.map(note => [note.text, note.start, note.starter]), [['est', 8, true]]);
  assert.match(start.notes[0]!.hint, /Conservá «le bébé»/u);
  assert.doesNotMatch(start.notes[0]!.hint, /vient de|passé récent/iu);
  assert.deepEqual(frenchFeedback(prompt, 'Le bébé est déjà réveillé.').notes, []);
  assert.deepEqual(frenchFeedback(restaurant, 'Le bébé est').notes, []);
  const dinner = FRENCH_SENTENCES.find(sentence => sentence.spanish.startsWith('Ayer a las ocho,'))!;
  assert.equal(frenchFeedback(dinner, 'yer a').notes[0]!.correction, 'Hier à');
  assert.deepEqual(frenchFeedback(dinner, 'Hier à').notes, []);
  assert.deepEqual(frenchFeedback(restaurant, 'yer a').notes, []);
});

test('All authored words lead to a single dictionary entry with French definitions and independent bilingual examples', () => {
  const terms = new Set(frenchGlossaryTerms());
  const answers = new Set(FRENCH_SENTENCES.flatMap(sentence => sentence.alternatives.map(option => option.text)));
  const examples = new Set<string>();
  const forms = new Map<string, string>();
  for (const lemma of Object.keys(dictionary)) {
    const entry = frenchEntry(lemma)!;
    assert.equal(entry.lemma, lemma);
    assert.ok(terms.has(lemma));
    assert.ok(entry.kind.trim() && entry.senses.length);
    for (const form of [lemma.toLowerCase(), entry.plural, ...(entry.forms ?? [])]) {
      if (!form) continue;
      assert.equal(forms.get(form) ?? lemma, lemma, form);
      forms.set(form, lemma);
      assert.equal(frenchEntry(form)?.lemma, lemma, form);
    }
    for (const sense of entry.senses) {
      assert.ok(sense.definition.trim() && sense.example.trim() && sense.spanish.trim(), lemma);
      assert.notEqual(sense.example, sense.spanish);
      assert.equal(answers.has(sense.example), false, sense.example);
      assert.equal(examples.has(sense.example), false, sense.example);
      examples.add(sense.example);
      assert.ok(terms.has(sense.example), 'Every example can use the configured course voice');
    }
  }
  for (const word of Object.keys(glossary)) assert.ok(forms.has(word), word);
  assert.equal(frenchEntry('FENE\u0302TRE')?.plural, 'fenêtres');
  assert.equal(frenchEntry('voudrais')?.lemma, 'vouloir');
  assert.equal(frenchEntry("j'aimerais")?.lemma, 'aimer');
  assert.equal(frenchEntry('pourriez-vous')?.lemma, 'pouvoir');
  assert.equal(frenchEntry('marché')?.kind, 'nom masculin');
  assert.equal(frenchEntry('travaux')?.lemma, 'travail');
  assert.equal(frenchEntry('constructor'), undefined);
});

test('Each French prompt has a short independent reading hint without a complete answer or tense label', () => {
  const hints = new Map(Object.entries(sentenceHints));
  assert.equal(hints.size, FRENCH_SENTENCES.length);
  assert.equal(new Set(hints.values()).size, hints.size);
  for (const prompt of FRENCH_SENTENCES) {
    const hint = hints.get(prompt.id);
    assert.ok(hint && hint.length <= 160, prompt.id);
    assert.ok(!prompt.hintSeeds.includes(hint));
    assert.doesNotMatch(hint, /conditionnel|futur (?:simple|proche|antérieur)|imparfait|passé (?:composé|récent)|plus-que-parfait/iu);
    for (const { text } of prompt.alternatives) {
      assert.equal(hint.toLowerCase().includes(text.toLowerCase().replace(/[.!? ]+$/u, '')), false, prompt.id);
    }
  }
});

test('French coaching locates the actual passages and leaves the polite request intact', () => {
  const draft = 'je voudrais un table on la ventana';
  const { notes, resolved } = frenchFeedback(restaurant, draft);
  assert.equal(resolved, true);
  assert.deepEqual(notes.map(({ text, correction }) => [text, correction]), [
    ['un table', 'une table'], ['on', 'près de'], ['ventana', 'fenêtre'],
  ]);
  assert.match(notes[0]!.hint, /femenino/u);
  assert.match(notes[1]!.hint, /pronombre/u);
  assert.match(notes[2]!.hint, /español/u);
  for (const note of notes) assert.equal(draft.slice(note.start, note.start + note.text.length), note.text);

  const practice = createSentenceWrittenPractice({
    identity: { sessionId: 'session', exerciseId: 'phrase', generation: 1 }, userId: 'student', sentence: restaurant,
  });
  practice.edit(draft);
  practice.finalize();
  assert.equal(practice.getSnapshot().draft, draft);
  assert.equal(practice.getSnapshot().result?.status, 'different');
  assert.equal(practice.getSnapshot().result?.matchedAlternative, undefined);
  const event = practice.snapshotWrittenPractice()?.events.at(-1);
  assert.equal(event?.kind === 'attempt-result' && event.result, 'uncertain');
  practice.edit('Je voudrais une table près de la fenêtre.');
  practice.finalize();
  assert.equal(practice.getSnapshot().result?.matchedAlternative?.tense, 'fr-conditionnel-present');
  assert.equal(practice.getSnapshot().selectedTense, null);
});

test('A misplaced accent and a missing preposition produce one actionable edit for proximity', () => {
  for (const word of ['prés', 'PRE\u0301S', 'pres', 'près', 'pré']) {
    const draft = 'je voudrais une table ' + word + ' la fenêtre';
    const { notes, resolved } = frenchFeedback(restaurant, draft);
    assert.equal(resolved, true);
    assert.equal(notes.length, 1);
    const note = notes[0]!;
    assert.equal(note.text, word);
    assert.equal(note.start, draft.indexOf(word));
    assert.equal(note.correction, 'près de');
    assert.match(note.hint, /«de»/u);
    if (word !== 'près') assert.match(note.hint, /grave/u);
    assert.equal(compareWrittenTranslation(draft, restaurant.alternatives).status, 'different');
  }
  const withDe = frenchFeedback(restaurant, 'Je voudrais une table prés de la fenêtre.');
  assert.equal(withDe.notes[0]?.correction, 'près');
  for (const expression of ['a coté', 'à côte', 'à côté', 'a  cote']) {
    const draft = 'je voudrais une table ' + expression + ' la fenêtre';
    const { notes, resolved } = frenchFeedback(restaurant, draft);
    assert.ok(resolved);
    assert.deepEqual(notes.map(note => [note.text, note.correction]), [[expression, 'à côté de']]);
  }
  const accents = frenchFeedback(restaurant, 'Je voudrais un table a cote de la fenetre.');
  assert.equal(accents.resolved, true);
  assert.deepEqual(accents.notes.map(note => note.correction), ['une table', 'à côté', 'fenêtre']);
  assert.deepEqual(frenchFeedback(restaurant, 'De la fenêtre, on voit les prés.').notes, []);
});

test('French feedback respects variants, elisions, accents, punctuation and Unicode offsets', () => {
  for (const start of ['Je voudrais', "J'aimerais", 'Je souhaiterais']) {
    for (const location of ['près de', 'à côté de']) {
      const draft = start + ' une table ' + location + ' la fenêtre.';
      assert.equal(compareWrittenTranslation(draft, restaurant.alternatives).status, 'matched');
    }
  }
  for (const [draft, expected] of [
    ['Je aimerais une table près de la fenêtre.', ['j’aimerais']],
    ['Je voudrais une table pres de la fenetre', ['près', 'fenêtre']],
    ['Je voudrais une table près la fenêtre', ['près de']],
    ['Je voudrais une table à côté de le fenêtre.', ['la fenêtre']],
    ['Je voudrais une table pre\u0300s de la fene\u0302tre', []],
    ['On aimerait une table juste à côté de la fenêtre.', []],
    ['Pourrait-on avoir une table près de la fenêtre ?', []],
    ['La table, on la voudrait près de la fenêtre.', []],
    ['Une table au bord de la vitre, si possible.', []],
    ['On', []],
  ] as const) {
    assert.deepEqual(frenchFeedback(restaurant, draft).notes.map(note => note.correction), expected, draft);
  }
  const other = '🍽️ Je voudrais une table pre\u0300s de la ventana.';
  const partial = frenchFeedback(restaurant, other);
  assert.equal(partial.resolved, false, 'An unexplained difference may still need a review');
  assert.equal(partial.notes[0]?.start, other.indexOf('ventana'));
});

test('Every authored French word has a local Spanish gloss and every authored answer stays free of coaching marks', () => {
  for (const sentence of FRENCH_SENTENCES) {
    for (const { text } of sentence.alternatives) {
      assert.deepEqual(frenchFeedback(sentence, text).notes, [], text);
      assert.ok(frenchGlossaryEntries(text).every(item => item.meaning?.trim()), text);
      for (const token of text.matchAll(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu)) {
        const gloss = frenchGloss(text, token.index);
        assert.ok(gloss?.meaning.trim(), sentence.id + ' ' + token[0]);
      }
    }
  }
});

test('The phrase dictionary groups the submitted wording without crossing punctuation or guessing absent terms', () => {
  const draft = 'je voudrais une table près de la fenêtre';
  const entries = frenchGlossaryEntries(draft);
  assert.deepEqual(entries.map(row => row.text), ['je voudrais', 'une table', 'près de', 'la fenêtre']);
  for (const entry of entries) {
    assert.equal(draft.slice(entry.start, entry.start + entry.text.length), entry.text);
    assert.equal(entry.meaning, frenchGloss(draft, entry.start)?.expression?.meaning);
  }
  assert.deepEqual(frenchGlossaryEntries('près, de').map(row => row.text), ['près', 'de']);
  assert.deepEqual(frenchGlossaryEntries('En train de lire dans le train.').map(row => row.text), ['En train de', 'lire', 'dans', 'le', 'train']);
  assert.equal(frenchGlossaryEntries('constructor')[0]?.meaning, undefined);
});

test('French omissions need both neighbors and a complete grammatical repair', () => {
  const examples = [
    ['Je voudrais une table près de la fenêtre.', 'Je voudrais table près de fenêtre.', ['une table', 'la fenêtre']],
    ['Je voudrais une table à côté de la fenêtre.', 'Je voudrais une table à côté la fenêtre.', ['à côté de']],
    ['Je prends le train chaque matin.', 'Je prends train chaque matin.', ['le train']],
    ['Je connais les conditions du contrat.', 'Je connais conditions du contrat.', ['les conditions']],
    ['Elle est sortie de la maison à huit heures.', 'Elle sortie de la maison à huit heures.', ['est sortie']],
    ['Je voudrais un café, s’il vous plaît.', 'Je voudrais un café, si il vous plaît.', ['s’il']],
  ] as const;
  for (const [answer, draft, expected] of examples) {
    const prompt = FRENCH_SENTENCES.find(sentence => sentence.alternatives.some(alt => alt.text === answer))!;
    const { notes, resolved } = frenchFeedback(prompt, draft);
    assert.equal(resolved, true, draft);
    assert.deepEqual(notes.map(note => note.correction), expected, draft);
  }
  for (const draft of ['Je voudrais table.', 'Je voudrais une table de fenêtre.', 'Une table, près de la fenêtre.']) {
    assert.deepEqual(frenchFeedback(restaurant, draft).notes, [], draft);
  }
});

test('French glosses distinguish repeated words, expressions and unknown forms', () => {
  const draft = 'Près de la fenêtre, à côté de la table.';
  assert.equal(frenchGloss(draft, draft.indexOf('de'))?.expression?.text, 'Près de');
  assert.equal(frenchGloss(draft, draft.lastIndexOf('de'))?.expression?.text, 'à côté de');
  assert.match(frenchGloss('On travaille', 0)!.meaning, /pronombre/u);
  assert.match(frenchGloss("J'aimerais une table", 0)!.meaning, /gustaría/u);
  assert.match(frenchGloss('FENE\u0302TRE', 0)!.meaning, /ventana/u);
  assert.equal(frenchGloss('près, de', 0)?.expression, undefined);
  assert.equal(frenchGloss('constructor', 0), undefined);
  assert.equal(frenchGloss('près de', 2), undefined);
  const idiom = 'En train de lire dans le train.';
  assert.match(frenchGloss(idiom, idiom.indexOf('train'))!.expression!.meaning, /acción está en curso/u);
  assert.equal(frenchGloss(idiom, idiom.lastIndexOf('train'))!.expression, undefined);
  assert.equal(frenchGloss('Pommes de terre', 0)!.expression!.meaning, 'papas o patatas');
});

test('Ambiguous spellings and verb endings require the rest of the answer to support a correction', () => {
  const home = FRENCH_SENTENCES.find(sentence => sentence.id === 'fr-sentence-present-g1-v1')!;
  const market = FRENCH_SENTENCES.find(sentence => sentence.id === 'fr-sentence-futur-simple-g1-v1')!;
  assert.deepEqual(frenchFeedback(home, 'Je suis a la maison.').notes.map(item => item.correction), ['à']);
  assert.deepEqual(frenchFeedback(home, 'Il y a quelqu’un chez moi.').notes, []);
  assert.deepEqual(frenchFeedback(market, 'Je marche jusqu’au marché demain.').notes, []);
  assert.deepEqual(frenchFeedback(market, 'Demain, j’irai à le marché.').notes.map(item => item.correction), ['au']);
  assert.deepEqual(frenchFeedback(restaurant, 'Je voudrait une table près de la fenêtre.').notes.map(item => item.correction), ['voudrais']);
  assert.deepEqual(frenchFeedback(restaurant, 'Elle voudrait une table près de la fenêtre.').notes, []);
  assert.deepEqual(frenchFeedback(restaurant, 'Je voudrais une table on la fenetre.').notes.map(item => item.correction), ['près de', 'fenêtre']);
});
