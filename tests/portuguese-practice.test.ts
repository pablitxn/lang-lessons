import assert from 'node:assert/strict';
import test from 'node:test';
import { assessSpelling } from '../src/assessment/spelling';
import { PORTUGUESE_VERBS, PORTUGUESE_SENTENCES, FRENCH_SENTENCES } from '../src/content';
import { requiredObligations } from '../src/contracts';
import { parseWrittenSnapshot } from '../src/features/progress/written-snapshot-store';
import { portugueseFeedback } from '../src/features/sentences/portuguese-feedback';
import { compareWrittenTranslation } from '../src/features/sentences/written-comparison';
import { createSentenceWrittenPractice } from '../src/features/sentences/written-practice';

const identity = { sessionId: 'session', exerciseId: 'exercise', generation: 1 };

function prompt(spanish: string) {
  const match = PORTUGUESE_SENTENCES.find(item => item.spanish === spanish);
  assert.ok(match, spanish);
  return match;
}

test('Portuguese spelling accepts canonical accents and reviewed double participles, without credit for unrelated verbs or audio', () => {
  assert.deepEqual(requiredObligations('verb-image', 'pt'), requiredObligations('verb-image', 'fr'));
  assert.ok(!requiredObligations('verb-visible', 'pt').includes('spelling:infinitive'));
  const spell = (lemma: string, slot: 'infinitive' | 'present' | 'participle' | 'past', text: string) => {
    const verb = PORTUGUESE_VERBS.find(entry => entry.lemma === lemma)!;
    return assessSpelling({ ...identity, mode: 'verb-image', verb }, { ...identity,
      obligation: `spelling:${slot}`, attemptId: 'attempt', revision: 1 }, text, 'typed');
  };
  assert.equal(spell('pôr', 'infinitive', 'POR').status, 'incorrect');
  assert.equal(spell('pôr', 'infinitive', 'PO\u0302R').status, 'accepted');
  assert.equal(spell('fazer', 'present', 'faco').status, 'incorrect');
  assert.equal(spell('fazer', 'present', 'faço').source.kind, 'typed');
  assert.equal(spell('fazer', 'past', 'fiz').status, 'uncertain');
  for (const word of ['pago', 'pagado']) assert.equal(spell('pagar', 'participle', word).status, 'accepted');
  assert.equal(spell('pegar', 'participle', 'pago').status, 'incorrect');
});

test('Portuguese revisions use offsets in the original draft and only propose edits that fully recover a reference', () => {
  for (const [spanish, draft, phrase, suggestion] of [
    ['Estoy en casa.', 'Estoy em casa.', 'Estoy', 'Estou'],
    ['La investigadora revisa el informe.', 'A pesquisadora revisa o informe.', 'informe', 'relatório'],
    ['Vivo cerca de la estación.', 'Eu moro perto de a estação.', 'de a', 'da'],
    ['No tengo tiempo hoy.', 'Eu no tenho tempo hoje.', 'no', 'não'],
    ['¿Te gusta el café?', 'Voce gosta de café?', 'Voce', 'Você'],
    ['¿Te gusta el café?', 'Você gostas de café?', 'gostas', 'gosta'],
    ['¿Te gusta el café?', 'Você gosta café?', 'café', 'de café'],
    ['Estoy leyendo un libro.', 'Eu estou a ler um livro.', 'a ler', 'lendo'],
    ['Acabo de llegar.', 'Acabei chegar.', 'chegar', 'de chegar'],
    ['Voy a comer ahora.', 'Vou a comer agora.', 'a comer', 'comer'],
    ['¿Qué vas a hacer cuando lo veas?', 'O que você vai fazer quando o ver?', 'ver', 'vir'],
    ['¿Quién revisará los datos si el técnico no viene?', 'Quem revisará os dados se o técnico não vir?', 'vir', 'vier'],
  ] as const) {
    const sentence = prompt(spanish);
    const feedback = portugueseFeedback(sentence, draft);
    assert.ok(feedback.resolved, draft);
    assert.equal(feedback.notes.length, 1, draft);
    const note = feedback.notes[0]!;
    assert.equal(note.text, phrase);
    assert.equal(note.correction, suggestion);
    assert.ok(note.hint.length > 20);
    const revised = draft.slice(0, note.start) + suggestion + draft.slice(note.start + phrase.length);
    assert.equal(compareWrittenTranslation(revised, sentence.alternatives).status, 'matched');
  }
  const combined = portugueseFeedback(prompt('¿Te gusta el café?'), 'Voce gostas de cafe?');
  assert.deepEqual(combined.notes.map(note => [note.start, note.correction]), [[0, 'Você'], [5, 'gosta'], [15, 'café']]);
  assert.equal(portugueseFeedback(prompt('Voy a comer ahora.'), 'Eu vou').notes[0]?.starter, true);
  assert.deepEqual(portugueseFeedback(prompt('Estoy en casa.'), 'Já cheguei ao meu apartamento.'), { notes: [], resolved: false });
  assert.equal(portugueseFeedback(prompt('Estoy leyendo un libro.'), 'Estou lendo o livro.').resolved, false);
  assert.equal(portugueseFeedback(FRENCH_SENTENCES[0]!, 'Estoy em casa.').resolved, false);
});

test('Brazilian questions retain punctuation, nasal vowels and typographic apostrophes', () => {
  const question = prompt('¿Te gusta el café?');
  assert.ok(compareWrittenTranslation('Você gosta de café.', question.alternatives).missingQuestionMark);
  assert.equal(compareWrittenTranslation('VOCÊ GOSTA DE CAFÉ?', question.alternatives).status, 'matched');
  assert.equal(compareWrittenTranslation('Você gosta de cafe?', question.alternatives).status, 'different');
  assert.equal(compareWrittenTranslation("Você me daria um copo d'água?", prompt('¿Me darías un vaso de agua?').alternatives).status, 'matched');
  assert.equal(compareWrittenTranslation('Nao tenho tempo hoje.', prompt('No tengo tiempo hoy.').alternatives).status, 'different');
});

test('changing a Portuguese translation invalidates its tense and saved work rejects the wrong account, attempt and language', () => {
  const sentence = prompt('Acabo de llegar.');
  const options = { identity, sentence, userId: 'learner' };
  const practice = createSentenceWrittenPractice(options);
  practice.edit('Cheguei agora.');
  practice.finalize();
  assert.equal(practice.getSnapshot().result?.matchedAlternative?.tense, 'pt-perfeito');
  practice.selectTense('fr-passe-recent');
  assert.equal(practice.getSnapshot().selectedTense, null);
  practice.selectTense('pt-recente');
  practice.selectTense('pt-perfeito');
  const saved = practice.snapshotWrittenPractice()!;
  assert.deepEqual(saved.events.flatMap(event => event.kind === 'attempt-result' ? [event.result] : []), ['accepted', 'incorrect', 'accepted']);
  const scope = { userId: 'learner', sessionId: identity.sessionId };
  assert.ok(parseWrittenSnapshot(scope, saved));
  assert.equal(parseWrittenSnapshot(scope, { ...saved, selectedTense: 'fr-present' }), null);
  const reopened = createSentenceWrittenPractice(options);
  for (const invalid of [{ userId: 'someone' }, { identity: { ...identity, generation: 2 } },
    { sentenceId: FRENCH_SENTENCES[0]!.id }, { events: [...saved.events, saved.events[0]] },
    { selectedTense: 'pt-recente' }, { selectedTense: 'present-perfect' }]) {
    assert.equal(reopened.restoreWrittenPractice({ ...saved, ...invalid }), false);
  }
  assert.equal(reopened.restoreWrittenPractice(saved), true);
  reopened.edit('Acabei de chegar.');
  assert.equal(reopened.getSnapshot().selectedTense, null);
  assert.deepEqual(reopened.snapshotWrittenPractice()!.events.slice(-2).map(event => event.kind), ['attempt-invalidated', 'attempt-invalidated']);
  reopened.finalize();
  assert.equal(reopened.getSnapshot().result?.matchedAlternative?.tense, 'pt-recente');
  reopened.edit('Já estou aqui.');
  reopened.finalize();
  const last = reopened.snapshotWrittenPractice()!.events.at(-1)!;
  assert.equal(last.kind, 'attempt-result');
  assert.equal(last.result, 'uncertain');
});
