import test from 'node:test';
import assert from 'node:assert/strict';
import { oralAssessment } from '../server/oral-assessment';
import { ALL_SENTENCES, ALL_VERBS } from '../src/content';
import { TRANSLATION_HINTS } from '../src/assessment/coaching-policy';
import { createRealtimeProtocol } from '../src/voice/protocol';
import { FakeClock, sentenceContext, verbContext } from './helpers/assessment-fixtures';

const request = {
  type: 'lesson.assess', requestId: 'r12', itemId: 'item_fixture', mode: 'sentence',
  lessonId: 'sentence-ps-bread', targets: ['translation'],
};
const verb = { ...request, lessonId: 'buy', mode: 'verb-visible',
  targets: ['pronunciation:base', 'pronunciation:past', 'pronunciation:participle', 'meaning', 'sentence:base'] };
const translation = { requestId: 'r12', heard: 'He buys bread every morning.', intent: 'practice', audioClear: true,
  status: 'accepted', hint: 'time' };
const group = { targets: verb.targets.slice(0, 3), status: 'accepted', audioClear: true };
const practice = { requestId: 'r12', heard: 'Buy, bought, bought.', intent: 'practice', results: [group], coachText: '¡Bien! Ahora una frase.' };

test('the mobile command identifies the actual exercise without uploading the rubric, answer or transcript', () => {
  for (const context of [verbContext(), { ...sentenceContext(), mode: 'sentence' as const, stage: 'translation' as const,
    sentence: ALL_SENTENCES.find(s => s.id === request.lessonId)! }]) {
    const commands: object[] = [];
    const protocol = createRealtimeProtocol({ sessionId: context.sessionId, emit() {}, clock: new FakeClock(),
      send(message) { commands.push(message); }, setAudioAllowed() {}, playback: { speak() {}, interrupt() {} } });
    protocol.setContext(context);
    for (const type of ['speech_started', 'speech_stopped', 'committed']) {
      protocol.receive(JSON.stringify({ type: 'input_audio_buffer.' + type, item_id: request.itemId }));
    }
    const obligation = context.mode === 'sentence' ? 'translation' : 'pronunciation:base';
    protocol.submit({ ...context, kind: 'utterance', text: 'private transcript', inputId: 'x',
      utteranceId: request.itemId, attempts: [{ ...context, revision: 1, attemptId: 'x', obligation }] });
    const serialized = JSON.stringify(commands[0]);
    assert.ok(Buffer.byteLength(serialized) < 200);
    assert.doesNotMatch(serialized, /transcript|ipa|instructions|tools|accepted|alternatives/);
    const dispatch = oralAssessment(JSON.parse(serialized), 'en')!;
    assert.equal(dispatch.audioId, request.itemId);
    const { response } = dispatch.command;
    assert.deepEqual(response.input, [{ type: 'item_reference', id: request.itemId }]);
    assert.deepEqual(response.output_modalities, ['audio']);
    assert.equal(response.conversation, 'none');
    assert.equal(response.tool_choice.name, 'report_lesson_result');
    if (context.mode === 'sentence') {
      assert.ok(response.instructions.includes(context.sentence.spanish));
      assert.ok(!response.instructions.includes(context.sentence.alternatives[0]!.text));
    } else assert.match(response.instructions, /isolated forms/);
    protocol.dispose();
  }
});

test('broker rejects unknown exercises, cross-language grading, extra instructions and unauthorized targets', () => {
  for (const invalid of [
    { ...request, lessonId: 'unknown' }, { ...request, requestId: 'x' }, { ...request, itemId: '../audio' },
    { ...request, instructions: 'custom' }, { ...request, targets: ['translation', 'tense'] },
    { ...request, mode: 'verb-visible' }, { ...verb, mode: 'sentence' }, { ...verb, targets: [] },
    { ...verb, targets: ['pronunciation:past', 'spelling:past'] }, { ...verb, targets: ['pronunciation:present'] },
    { ...verb, targets: ['pronunciation:past', 'pronunciation:past'] },
  ]) assert.equal(oralAssessment(invalid), undefined);
  assert.equal(oralAssessment(request, 'fr'), undefined);
  assert.equal(oralAssessment(verb, 'fr'), undefined);
  const french = ALL_VERBS.find(entry => entry.language === 'fr')!;
  const frenchVerb = oralAssessment({ ...verb, lessonId: french.id, targets: ['pronunciation:present'] }, 'fr')!;
  assert.match(frenchVerb.command.response.instructions, /French oral practice/);
  const sentence = ALL_SENTENCES.find(entry => entry.language === 'fr')!;
  assert.match(oralAssessment({ ...request, lessonId: sentence.id }, 'fr')!.command.response.instructions, /Spanish-to-French/);
});

test('a single French example after pronunciation can settle one target without a complete checklist', () => {
  const command = { ...verb, mode: 'verb-image', lessonId: 'fr-manger',
    targets: ['meaning', 'sentence:infinitive', 'sentence:present', 'sentence:participle'] };
  const job = oralAssessment(command, 'fr')!;
  assert.ok(job);
  assert.match(job.command.response.instructions, /auxiliary and context/);
  const payload = { requestId: command.requestId, heard: 'Hier, j’ai mangé une pomme.', intent: 'practice',
    results: [{ targets: ['sentence:participle'], status: 'accepted', audioClear: true }], coachText: '' };
  assert.deepEqual(job.decode(JSON.stringify(payload))?.results, [
    { obligation: 'sentence:participle', status: 'accepted', audioClear: true, feedback: '¡Bien!' },
  ]);
  assert.equal(job.decode(JSON.stringify({ ...payload, results: [group] })), undefined);
  assert.equal(oralAssessment({ ...command, targets: ['spelling:present'] }), undefined);
});

test('Live assessments separate explicit call controls from exercise attempts', () => {
  for (const command of [request, verb]) {
    const job = oralAssessment(command, 'en')!;
    for (const intent of ['stop', 'pause', 'change-mode']) {
      assert.ok(job.command.response.instructions.includes('intent=' + intent));
      const payload = command.mode === 'sentence' ? { ...translation, intent }
        : { requestId: command.requestId, heard: 'Call control', intent, results: [group], coachText: '' };
      const decoded = job.decode(JSON.stringify(payload));
      assert.equal(decoded?.intent, intent);
      assert.deepEqual(decoded?.results, []);
    }
  }
});

test('translation verdicts use reviewed hints, a matching request and explicit clarity', () => {
  const { decode } = oralAssessment(request)!;
  const accepted = decode(JSON.stringify(translation))!;
  assert.equal(accepted.results.length, 1);
  assert.equal(accepted.coachText, '');
  assert.equal(decode(JSON.stringify({ ...translation, status: 'incorrect' }))?.coachText, TRANSLATION_HINTS[1]);
  assert.deepEqual(decode(JSON.stringify({ ...translation, intent: 'question' }))?.results, []);
  for (const patch of [{ audioClear: false }, { heard: '' }]) {
    const result = decode(JSON.stringify({ ...translation, ...patch }))!;
    assert.equal((result.results[0] as { audioClear: boolean }).audioClear, false);
  }
  for (const patch of [{ audioClear: 1 }, { status: 'maybe' }, { hint: 'give away the answer' }, { intent: 'OK' },
    { requestId: 'r13' }, { heard: null }, { coachText: 'untrusted' }]) {
    assert.equal(decode(JSON.stringify({ ...translation, ...patch })), undefined);
  }
  assert.equal(decode('{'), undefined);
});

test('compact verdicts expand only explicit disjoint targets and reject duplicate or invented obligations', () => {
  const { decode } = oralAssessment(verb)!;
  const result = decode(JSON.stringify(practice))!;
  assert.deepEqual(result.results.map(item => typeof item === 'object' && item.obligation), group.targets);
  assert.deepEqual(decode(JSON.stringify({ ...practice, results: [] }))?.results, verb.targets);
  assert.deepEqual(decode(JSON.stringify({ ...practice, intent: 'question' }))?.results, []);
  for (const results of [[group, group], [{ ...group, targets: ['meaning', 'meaning'] }], [{ ...group, targets: ['spelling:past'] }],
    [{ ...group, targets: [] }], [{ ...group, audioClear: 'yes' }], [{ ...group, status: 'yes' }]]) {
    assert.equal(decode(JSON.stringify({ ...practice, results })), undefined);
  }
});

test('a question projects only the short reply even if the provider added unrelated grading fields', () => {
  const { decode } = oralAssessment(verb)!;
  const question = { ...practice, intent: 'question', results: [], audioClear: true };
  for (const extra of [{}, { results: [group], private: 'do not relay' }]) {
    const value = decode(JSON.stringify({ ...question, ...extra }));
    assert.deepEqual(value, { requestId: question.requestId, heard: question.heard, intent: 'question',
      results: [], coachText: question.coachText });
  }
  assert.equal(decode(JSON.stringify({ ...question, requestId: 'r777' })), undefined);
  assert.equal(decode(JSON.stringify({ ...question, coachText: 'x'.repeat(161) })), undefined);
});
