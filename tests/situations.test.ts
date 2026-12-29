import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { hasAllEvidence, isLessonMode, requiredObligations } from '../src/contracts';
import { situationChoices, situationIds, followUpSteps, type SituationId } from '../src/content/situation-choices';
import { situationCourses } from '../src/content/situation-course';
import { afterReply, lineFor, newScenes, respond, turnFor, writingNote } from '../src/features/situations/dialogue';
import { parseWrittenSnapshot } from '../src/features/progress/written-snapshot-store';
import { parseSettings } from '../src/platform/settings-store';
import { DEFAULT_SETTINGS } from '../src/contracts/settings';
import { createApplicationClient } from '../src/platform/application-client';
import photos from '../content/fr/situations/asset-ledger.json' with { type: 'json' };
import { situationLines } from '../src/content/situation-lines';

const { assets } = photos;
const identity = { sessionId: 'session', exerciseId: 'roleplay', generation: 1 };
const scope = { userId: 'learner', sessionId: identity.sessionId };
const progress = (id: SituationId, answers: string[] = []) => ({ id, answers, draft: '' });
const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

for (const language of ['fr', 'pt'] as const) test(`each ${language} branch is playable and has an authorized Live line for each turn and conclusion`, () => {
  const { scenes } = situationCourses[language];
  const clarifications = language === 'pt'
    ? ['Sim', 'O das 16h30', 'Um pão francês', 'Dois croissants', 'Quinta', 'Perfeito']
    : ['Oui', 'Celui de 16h30', 'Une baguette', 'Deux croissants', 'Jeudi', 'Parfait'];
  let endings = 0;
  const spoken = new Set<string>();
  const questions = new Set<string>();
  function visit(id: SituationId, answers: string[] = []) {
    const current = progress(id, answers);
    const line = lineFor(current, language);
    assert.ok(line.length > 10);
    spoken.add(line);
    const step = scenes[id].turns[answers.length];
    if (!step) {
      assert.equal(answers.length, 3);
      endings++;
      assert.equal(respond(current, 'encore', language), null);
      return;
    }
    assert.ok(step.hint && step.prompt);
    assert.deepEqual(step.choices.map(option => option.id).sort(), [...situationChoices[id][answers.length]!].sort());
    for (const option of step.choices) {
      assert.deepEqual(respond(current, option.example, language), { kind: 'advance', answer: option.id }, option.example);
      visit(id, [...answers, option.id]);
    }
    for (const phrase of clarifications) {
      const result = respond(current, phrase, language);
      if (result?.kind === 'clarify') {
        questions.add(result.question);
        assert.deepEqual(followUpSteps[result.question], [id, answers.length]);
        const pending = afterReply(current, result);
        spoken.add(lineFor(pending, language));
        const active = turnFor(pending, language)!;
        assert.equal(active.choices.length, 1);
        assert.equal(active.choices[0]!.id, step.choices[0]!.id);
        assert.notEqual(active.hint, step.hint);
        const again = respond(pending, language === 'pt' ? 'Pode repetir, por favor?' : 'Pardon, plus lentement ?', language);
        assert.equal(again?.kind, 'repeat');
        assert.deepEqual(afterReply(pending, again), pending);
        const answer = respond(pending, active.choices[0]!.example, language);
        assert.equal(answer?.kind, 'advance', active.choices[0]!.example);
        assert.equal(afterReply(pending, answer).followUp, undefined);
      }
    }
    assert.equal(respond(current, '  ', language), null);
    assert.equal(respond(current, 'Lorem ipsum', language)?.kind, 'retry');
  }
  for (const scene of situationIds) visit(scene);
  assert.deepEqual([...questions].sort(), Object.keys(followUpSteps).sort());
  assert.equal(endings, 14);
  assert.equal(spoken.size, language === 'pt' ? 36 : 34);
  assert.deepEqual([...spoken].sort(), [...situationLines.values()].filter(line => line.language === language).map(item => item.text).sort());
});

test('each scene has one reviewed local photo with rights, provenance and accessible cues', () => {
  assert.deepEqual(assets.map(photo => photo.content_id), situationIds);
  for (const photo of assets) {
    assert.equal(photo.media_type, 'photograph');
    assert.equal(photo.file, 'public' + photo.src);
    assert.ok(photo.src.startsWith('/images/situations/'));
    assert.equal(photo.review_status, 'source-and-visual-reviewed');
    assert.equal(new URL(photo.source_url).hostname, 'www.pexels.com');
    assert.ok(photo.creator && photo.license_url && photo.reviewed_on && photo.alt_fr && photo.nonvisual_cue_es && photo.context_es);
    assert.equal(hash(photo.file), photo.sha256);
    assert.equal(photo.thumbnail.download_url, photo.download_url.replace('w=960', 'w=240'));
    assert.equal(hash('public' + photo.thumbnail.src), photo.thumbnail.sha256);
  }
});

test('the conversation accepts typed and dictated times, including contractions and omitted accents', () => {
  const start = progress('gare');
  for (const answer of ['Le train arrive à quelle heure ?', 'Quand arrive-t-on ?', 'Est-ce qu’on sera à Lyon avant dix-huit heures ?', 'A quelle heure est l’arrivee ?', 'À quelle heure arrivons-nous ?', 'Combien de temps dure le trajet ?']) {
    assert.equal(respond(start, answer)?.kind, 'advance', answer);
  }
  const offer = progress('gare', ['arrival']);
  for (const answer of ['Je prends le direct', 'Celui de 15h45', 'Le train de quinze heures quarante-cinq', 'Je veux celui à quarante-huit euros.', 'Celui de seize heures moins le quart']) {
    assert.deepEqual(respond(offer, answer), { kind: 'advance', answer: 'direct' }, answer);
  }
  const booking = progress('telephone', ['reschedule', 'friday']);
  for (const answer of ['17 h 30', '17:30', 'dix-sept heures trente', 'Cinq heures et demie']) {
    assert.deepEqual(respond(booking, answer), { kind: 'advance', answer: 'early' }, answer);
  }
  assert.deepEqual(respond(booking, 'Je préfère dix-huit heures trente'), { kind: 'advance', answer: 'late' });
});

test('a clarification does not advance, negative or ambiguous replies do not buy a ticket', () => {
  const first = progress('gare');
  assert.equal(respond(first, 'Oui, réservez-moi une place')?.kind, 'clarify');
  assert.equal(respond(first, 'Avant 18 h')?.kind, 'advance');
  assert.equal(respond({ ...first, followUp: 'deadline' }, 'Dix-huit heures')?.kind, 'advance');
  assert.equal(respond(first, 'Dix-huit heures')?.kind, 'retry');
  const offer = progress('gare', ['arrival']);
  assert.equal(respond(offer, 'Celui de 16 h 30')?.kind, 'clarify');
  assert.equal(respond(offer, 'Oui')?.kind, 'retry');
  assert.equal(respond({ ...offer, followUp: 'direct' }, 'Oui')?.kind, 'advance');
  assert.equal(respond(offer, 'Je ne veux pas le direct')?.kind, 'retry');
  const seat = progress('gare', ['arrival', 'direct']);
  assert.equal(respond(seat, 'La fenêtre ou le couloir ?')?.kind, 'retry');
  assert.equal(respond(seat, 'Pas côté fenêtre')?.kind, 'retry');
  assert.deepEqual(respond(seat, 'Pas la fenêtre, plutôt le couloir'), { kind: 'advance', answer: 'aisle' });
  assert.equal(respond(progress('hotel', ['noise', 'price']), 'Non, merci')?.kind, 'retry');
  assert.deepEqual(respond(offer, 'Pardon, pouvez-vous répéter ?'), { kind: 'repeat' });
});

test('the baker can take an order in two turns, with a different subtotal recap for each substitution', () => {
  const initial = progress('boulangerie');
  const both = [['Une baguette', 'Deux, merci'], ['Deux croissants', 'Et une baguette aussi']];
  for (const [part, rest] of both) {
    const result = respond(initial, part!);
    assert.equal(result?.kind, 'clarify');
    assert.deepEqual(respond(afterReply(initial, result), rest!), { kind: 'advance', answer: 'order' });
  }
  assert.match(lineFor(progress('boulangerie', ['order', 'brioche'])), /une brioche/);
  assert.match(lineFor(progress('boulangerie', ['order', 'chocolate'])), /un pain au chocolat/);
});

test('written coaching distinguishes common spelling slips from correctly formed replies', () => {
  assert.match(writingNote('A quel heure arrive-t-il ?')!, /quelle heure/);
  assert.match(writingNote('Je prend le direct.')!, /prends/);
  assert.match(writingNote('Deux croissant, merci !')!, /deux croissants/);
  assert.equal(writingNote('Je prends le direct de 15 h 45.'), undefined);
  assert.equal(writingNote('Je voudrais deux croissants.'), undefined);
});

test('role play persistence only accepts scoped typed drafts and valid, complete sets of branch coordinates', () => {
  const scenes = newScenes();
  const valid = { kind: 'situations', identity, userId: scope.userId, schemaVersion: 1, current: 'gare', scenes };
  const parse = (first: unknown) => parseWrittenSnapshot(scope, { ...valid, scenes: [first, ...scenes.slice(1)] });
  assert.deepEqual(parseWrittenSnapshot(scope, valid), valid);
  assert.equal(parseWrittenSnapshot({ ...scope, userId: 'other' }, valid), null);
  assert.equal(parseWrittenSnapshot({ ...scope, sessionId: 'other' }, valid), null);
  assert.equal(parseWrittenSnapshot(scope, { ...valid, current: 'arbitrary' }), null);
  assert.equal(parseWrittenSnapshot(scope, { ...valid, scenes: [] }), null);
  assert.ok(parse({ ...scenes[0], answers: ['arrival'], draft: 'Je préfère' }));
  assert.ok(parse({ ...scenes[0], followUp: 'deadline' }));
  assert.equal(parse({ ...scenes[0], followUp: 'constructor' }), null);
  assert.equal(parse({ ...scenes[0], followUp: 'price' }), null);
  assert.equal(parse({ ...scenes[0], followUp: 'deadline', answers: ['arrival'] }), null);
  assert.equal(parse({ ...scenes[0], transcript: 'no speech in storage' }), null);
  assert.equal(parse({ ...scenes[0], draft: 'X'.repeat(401) }), null);
  assert.equal(parse({ ...scenes[0], answers: ['direct'] }), null);
  assert.equal(parse({ ...scenes[0], answers: ['arrival', 'direct', 'window'], draft: 'obsolete' }), null);
  assert.equal(parse(scenes[1]), null);
});

test('role plays have no graded oral obligations and cannot enter English preferences or session responses', async () => {
  assert.deepEqual(requiredObligations('situations', 'fr'), []);
  assert.equal(hasAllEvidence('situations', identity, {}, true, 'fr'), false);
  assert.equal(isLessonMode('situations', 'en'), false);
  const preference = { ...DEFAULT_SETTINGS, preferredMode: 'situations' };
  assert.equal(parseSettings(preference), null);
  assert.equal(parseSettings({ ...preference, learningLanguage: 'fr' })?.preferredMode, 'situations');
  const current = (language: string) => createApplicationClient(async () => Response.json({
    session: { sessionId: 'play', mode: 'situations', language, status: 'open', revision: 1 }, callState: 'none',
  })).practice.current();
  assert.equal((await current('fr'))?.session.mode, 'situations');
  await assert.rejects(current('en'));
});

test('Brazilian replies preserve time constraints, revisions, quantities and refusals', () => {
  function answer(id: SituationId, answers: string[], text: string) {
    const result = respond(progress(id, answers), text, 'pt');
    return result?.kind === 'advance' ? result.answer : result?.kind;
  }
  for (const [phrase, result] of [
    ['Às 17h30.', 'early'], ['Às dezoito e trinta.', 'late'], ['Prefiro a primeira, pensando bem, a segunda.', 'late'],
    ['Às 5h30 da manhã.', 'retry'], ['Quinta às 18h30.', 'retry'], ['Sexta às 18h30.', 'late'],
    ['A segunda não.', 'retry'], ['Às cinco ou às seis e meia?', 'retry'], ['Às 17:30 ou 18:30?', 'retry'],
  ] as const) assert.equal(answer('telephone', ['reschedule', 'friday'], phrase), result, phrase);
  for (const phrase of ['Sexta às 22h.', 'Sexta às seis da manhã.', 'Na sexta às três da tarde.', 'Na sexta às 15h.', 'Não posso na sexta.', 'Sexta de manhã.']) {
    assert.notEqual(answer('telephone', ['reschedule'], phrase), 'friday', phrase);
  }
  assert.equal(answer('telephone', ['reschedule'], 'Quinta não dá, mas sexta depois das cinco sim.'), 'friday');
  assert.equal(answer('telephone', [], 'Não vou poder ir na terça.'), 'reschedule');
  assert.equal(answer('gare', ['arrival', 'direct'], 'Não quero a janela, mas prefiro o corredor.'), 'aisle');
  assert.equal(answer('gare', ['arrival', 'direct'], 'Não tenho preferência.'), 'either');
  assert.equal(answer('gare', ['arrival'], 'Prefiro o das quinze e quarenta e cinco.'), 'direct');
  assert.equal(answer('gare', ['arrival'], 'Quero o das quatro e meia.'), 'clarify');
  assert.equal(answer('boulangerie', [], 'Um pão francês e dois croissants.'), 'order');
  assert.equal(answer('boulangerie', [], 'Dois pães e dois croissants.'), 'retry');
  assert.equal(answer('boulangerie', ['order', 'chocolate'], 'Não quero pagar em dinheiro.'), 'retry');
  assert.equal(answer('cafe', [], 'Não posso tomar um café.'), 'retry');
  assert.equal(answer('cafe', ['invite'], 'Sábado ou domingo?'), 'retry');
  assert.equal(answer('hotel', ['noise', 'price'], 'Não, obrigado.'), 'retry');
  assert.equal(answer('hotel', [], 'Não consigo dormir com o barulho.'), 'noise');
  assert.match(writingNote('Dois croissant', 'pt')!, /plural/);
  assert.match(writingNote('Eu gostaria um café.', 'pt')!, /de/);
  assert.match(writingNote('Vou a pegar o direto.', 'pt')!, /sem/);
  assert.match(writingNote('As seis e meia.', 'pt')!, /grave/);
  assert.equal(writingNote('Às seis e meia.', 'pt'), undefined);
});

test('Portuguese situation snapshots are scoped to one student, language and authored step', () => {
  const snapshot = { schemaVersion: 1, kind: 'situations', identity, userId: scope.userId, language: 'pt', current: 'gare',
    scenes: newScenes().map(item => item.id === 'gare' ? { ...item, followUp: 'deadline', draft: 'Preciso chegar' } : item) };
  assert.deepEqual(parseWrittenSnapshot(scope, snapshot), snapshot);
  assert.equal(parseWrittenSnapshot({ ...scope, userId: 'another' }, snapshot), null);
  for (const unsafe of [{ language: 'en' }, { language: 'pt-BR' }, { audio: 'blob:recording' },
    { scenes: snapshot.scenes.map(row => ({ ...row, followUp: 'price' })) }]) {
    assert.equal(parseWrittenSnapshot(scope, { ...snapshot, ...unsafe }), null);
  }
});
