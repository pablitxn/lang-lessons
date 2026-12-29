import assert from 'node:assert/strict';
import test from 'node:test';
import { explanationAssessment, explanationObservation, oralAssessment } from '../server/oral-assessment';
import { lessonRequest } from '../server/lesson-request';
import { PORTUGUESE_SENTENCES, PORTUGUESE_VERBS } from '../src/content';
import { getTenseGuide } from '../src/content/tense-guide';
import { requestsAnswer } from '../src/voice/answer-request';
import { compactLessonRequest } from '../src/voice/lesson-request';
import { liveLesson, safeDiscussion } from '../src/voice/live-lesson';

const requestId = 'r32';
const itemId = 'audio_001';
const sentence = PORTUGUESE_SENTENCES.find(row => row.spanish === 'Cuando llegues, llamame.')!;
const targets = ['tense', 'structure', 'meaning-fit'];

test('a bare Portuguese label cannot establish structure or usage, and an ambiguous observation cannot generate audio evidence', () => {
  for (const { label, tense } of getTenseGuide('pt')) {
    assert.deepEqual(explanationObservation('Eu usei o ' + label + '.', 'pt'), { tense, bare: true, question: false }, label);
  }
  assert.equal(explanationObservation('Usei o presente, quer dizer, futuro do subjuntivo.', 'pt').tense, undefined);
  const assessment = explanationAssessment(sentence, requestId, itemId, targets, 'Quando você chegar, me ligue.');
  assert.match(assessment.command.response.instructions, /Brazilian Portuguese/);
  const report = (heard: string) => JSON.stringify({ requestId, heard, intent: 'practice', coachText: '',
    results: [{ targets, audioClear: true, status: 'accepted' }] });
  for (const label of ['Futuro do subjuntivo', 'Usé el futuro de subjuntivo.']) {
    const result = assessment.decode(report(label))!;
    assert.equal(typeof result.results[0], 'object');
    assert.deepEqual(result.results.slice(1), ['structure', 'meaning-fit']);
  }
  for (const label of ['Presente do indicativo', 'Qual é o tempo verbal', '¿Cómo se forma?']) {
    assert.deepEqual(assessment.decode(report(label))?.results, targets);
  }
  const full = report('Usei o futuro do subjuntivo porque a chegada é uma possibilidade futura. A forma chegar vem de chegaram.');
  assert.deepEqual(assessment.decode(full, null)?.results, targets);
  assert.deepEqual(assessment.decode(full, explanationObservation('Pretérito perfeito.', 'pt'))?.results, targets);
  assert.ok(assessment.decode(full, explanationObservation('Futuro do subjuntivo porque a ação ainda não aconteceu.', 'pt'))?.results.every(item => typeof item === 'object'));
  const empty = assessment.decode(report(''));
  assert.ok(empty?.results.every(item => typeof item === 'object' && !item.audioClear));
});

test('Portuguese answer requests are explicit and a later request for a hint relocks the current wording', () => {
  const task = { mode: 'sentence', stage: 'translation', sentence } as const;
  const answer = sentence.alternatives[0]!.text;
  const discussion = safeDiscussion(task);
  assert.ok(!liveLesson(task, answer).includes(answer));
  assert.equal(discussion.allow(answer), false);
  assert.equal(discussion.allow('Usá el futuro do subjuntivo.'), false);
  for (const text of ['Como se diz essa frase?', 'Me diga a resposta.', 'Qual é a tradução?', 'Pode me mostrar a solução?']) {
    assert.ok(requestsAnswer(text), text);
    discussion.hear(text, true);
    assert.equal(discussion.allow(answer), true);
    const message = compactLessonRequest(task, { kind: 'question', requestId, text });
    assert.match(lessonRequest(message, 'pt')!.command.response.instructions, /requested Brazilian Portuguese wording/);
    assert.equal(lessonRequest(message, 'fr'), undefined);
  }
  for (const text of ['Não me diga a resposta.', 'Me dá só uma dica.', 'Sem me dizer a tradução, como se diz?', 'Quero tentar.']) {
    assert.ok(!requestsAnswer(text), text);
    discussion.hear(text, true);
    assert.equal(discussion.allow(answer), false);
  }
});

test('compact Portuguese oral assessments reject foreign slots and send the intended form family with actual audio references', () => {
  const verb = PORTUGUESE_VERBS.find(item => item.lemma === 'pôr')!;
  const message = { type: 'lesson.assess', requestId, itemId, mode: 'verb-visible', lessonId: verb.id,
    targets: ['pronunciation:present', 'sentence:participle'] };
  const practice = oralAssessment(message, 'pt')!;
  assert.match(practice.command.response.instructions, /Brazilian Portuguese/);
  assert.match(practice.command.response.instructions, /ponho/);
  assert.deepEqual(practice.command.response.input, [{ type: 'item_reference', id: itemId }]);
  assert.equal(oralAssessment(message, 'fr'), undefined);
  assert.equal(oralAssessment({ ...message, targets: ['pronunciation:past'] }, 'pt'), undefined);
  const translation = oralAssessment({ ...message, mode: 'sentence', lessonId: sentence.id, targets: ['translation'] }, 'pt')!;
  assert.match(translation.command.response.instructions, /Spanish-to-Brazilian Portuguese/);
  assert.ok(!translation.command.response.instructions.includes(sentence.alternatives[0]!.text));
});
