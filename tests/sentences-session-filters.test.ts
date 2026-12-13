import assert from 'node:assert/strict';
import test from 'node:test';
import { SENTENCES } from '../src/content';
import { SentenceFixtureVoice } from '../src/features/sentences/__fixtures__/voice';
import { createSentenceSession } from '../src/features/sentences/session';

test('sentence updates reuse the filtered prompts until a selection changes', () => {
  const bread = SENTENCES.find(item => item.id === 'sentence-ps-bread')!;
  const tools = SENTENCES.find(item => item.id === 'sentence-ps-tools')!;
  let reads = 0;
  const otherLevel = { ...tools, get difficulty() { reads++; return tools.difficulty; } };
  let draws = 0;
  const voice = new SentenceFixtureVoice();
  const session = createSentenceSession({
    voice, sessionId: 'filtered-prompts', sentences: [bread, otherLevel],
    difficulty: bread.difficulty, random: () => { draws++; return 0; }, onComplete() {},
  });
  try {
    const initialReads = reads;
    session.editWritten('He');
    session.editWritten('He buys');
    session.setMuted(true);
    session.setDifficulty({ ...bread.difficulty });
    session.setTense('all');
    assert.equal(reads, initialReads);
    assert.equal(session.getSnapshot().nextPoolSize, 1);

    session.setTense('past-simple');
    assert.equal(session.getSnapshot().nextPoolSize, 0);
    assert.equal(session.skip(), false);
    assert.equal(session.getSnapshot().written.draft, 'He buys');
    session.setDifficulty(tools.difficulty);
    assert.equal(session.getSnapshot().nextPoolSize, 0);
    session.setTense('present-simple');
    assert.equal(session.getSnapshot().nextPoolSize, 1);
    assert.equal(draws, 1);
    assert.equal(session.skip(), true);
    assert.equal(draws, 2);
    assert.equal(voice.context.mode === 'sentence' && voice.context.sentence.id, tools.id);
  } finally { session.dispose(); }
});

test('only current written changes save a draft, even when a delayed check races a new edit', () => {
  const bread = SENTENCES.find(item => item.id === 'sentence-ps-bread')!;
  const changes: [string, boolean, string | null][] = [];
  const session = createSentenceSession({
    voice: new SentenceFixtureVoice(), sessionId: 'draft-changes', writtenPracticeUserId: 'student',
    difficulty: bread.difficulty, sentences: [bread], random: () => 0, onComplete() {},
    onWrittenPracticeChange(snapshot) {
      if (snapshot.kind === 'sentence') changes.push([snapshot.draft, snapshot.finalized, snapshot.selectedTense]);
    },
  });
  try {
    changes.length = 0;
    const answer = 'He buys bread every morning.';
    session.editWritten('He');
    session.editWritten(answer);
    session.editWritten(answer);
    session.finalizeWritten('He');
    assert.equal(session.getSnapshot().written.finalized, false);
    session.setMuted(true);
    session.finalizeWritten(answer);
    session.finalizeWritten();
    assert.equal(session.getSnapshot().written.result?.status, 'matched');
    session.setPresentationHold('tooltip', true);
    session.setPresentationHold('tooltip', false);
    session.selectWrittenTense('present-simple');
    session.selectWrittenTense('present-simple');
    session.editWritten('He');
    assert.equal(session.skip(), true);
    assert.deepEqual(changes, [
      ['He', false, null], [answer, false, null], [answer, true, null],
      [answer, true, 'present-simple'], ['He', false, null], ['', false, null],
    ]);
  } finally { session.dispose(); }
});
