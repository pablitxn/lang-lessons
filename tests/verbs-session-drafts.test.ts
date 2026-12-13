import assert from 'node:assert/strict';
import test from 'node:test';
import { VerbFixtureAdapter } from '../src/features/verbs/__fixtures__/adapter';
import { createVerbSession } from '../src/features/verbs/session';

test('verb drafts stay immutable across edits and are reused while checking spelling or changing focus', () => {
  const voice = new VerbFixtureAdapter('drafts', true);
  const session = createVerbSession({
    voice, mode: 'verb-image', sessionId: 'drafts', writtenPracticeUserId: 'student',
    random: () => 0, onComplete: () => assert.fail('Spelling cannot complete oral work'),
  });
  try {
    session.edit('past', 'was');
    const typed = session.getSnapshot().drafts;
    assert.ok(Object.isFrozen(typed));
    session.finalize('past', 'was');
    assert.equal(session.getSnapshot().assessment.evidence['spelling:past']?.status, 'accepted');
    assert.equal(session.getSnapshot().drafts, typed);
    session.controller.setInteraction({ inputFocused: true });
    assert.equal(session.getSnapshot().drafts, typed);

    const saved = session.snapshotWrittenPractice()!;
    assert.notEqual(saved.drafts, typed);
    session.edit('past', 'were');
    assert.equal(session.getSnapshot().drafts.past, 'were');
    assert.equal(typed.past, 'was');
    assert.equal(saved.drafts.past, 'was');
    assert.equal(saved.records[0]?.finalized, true);
    assert.equal(session.snapshotWrittenPractice()!.records[0]?.finalized, false);
  } finally { session.dispose(); }
});
