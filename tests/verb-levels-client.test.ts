import assert from 'node:assert/strict';
import test from 'node:test';
import { createVerbLevels, levelCounts } from '../src/platform/verb-levels';
import { ApplicationRequestError } from '../src/platform/application-client';

const totals = { en: 25, fr: 100 };
const parler = { verbId: 'fr-parler', level: 'review', revision: 1 };

test('self-assessment reads once, binds the account, and counts clear and unrated separately from learning', async () => {
  const calls: unknown[] = [];
  const levels = createVerbLevels('A/é', async (path, body, signal, headers) => {
    assert.equal(path, '/api/learning/verb-levels');
    assert.equal(headers?.['x-learning-account'], encodeURIComponent('A/é'));
    assert.ok(signal);
    calls.push(body);
    if (!body) return { totals, items: [parler, { verbId: 'be', level: 'known', revision: 4 }] };
    return calls.length === 2 ? { ...parler, revision: 2, level: null } : { ...parler, revision: 3, level: 'learn' };
  });
  await Promise.all([levels.load(), levels.load()]);
  await levels.load();
  assert.deepEqual(levelCounts(levels.getSnapshot(), 'en'), { known: 1, review: 0, learn: 0, unrated: 24 });
  assert.deepEqual(levelCounts(levels.getSnapshot(), 'fr'), { known: 0, review: 1, learn: 0, unrated: 99 });
  await levels.set(parler.verbId, null);
  assert.equal(levelCounts(levels.getSnapshot(), 'fr').unrated, 100);
  await levels.set(parler.verbId, 'learn');
  assert.deepEqual(levelCounts(levels.getSnapshot(), 'fr'), { known: 0, review: 0, learn: 1, unrated: 99 });
  assert.deepEqual(calls, [undefined, { verbId: parler.verbId, level: null, expectedRevision: 1 },
    { verbId: parler.verbId, level: 'learn', expectedRevision: 2 }]);
});

test('a late read cannot roll back a new rating and only the pending verb is locked', async () => {
  const requests: Array<(value: unknown) => void> = [];
  const levels = createVerbLevels('one', () => new Promise(resolve => requests.push(resolve)));
  const load = levels.load();
  requests[0]!({ totals, items: [parler] });
  await load;
  const refresh = levels.refresh();
  const save = levels.set(parler.verbId, 'known');
  await levels.set(parler.verbId, null);
  const second = levels.set('fr-choisir', 'learn');
  assert.equal(requests.length, 4);
  requests[3]!({ verbId: 'fr-choisir', level: 'learn', revision: 1 });
  await second;
  assert.equal(levels.getSnapshot().changes.get(parler.verbId), 'saving');
  requests[2]!({ ...parler, level: 'known', revision: 2 });
  await save;
  requests[1]!({ totals, items: [parler] });
  await refresh;
  assert.deepEqual(levelCounts(levels.getSnapshot(), 'fr'), { known: 1, learn: 1, review: 0, unrated: 98 });
  assert.equal(levels.getSnapshot().changes.size, 0);
});

test('a stale tab reloads the winning revision after conflict and never silently replays the losing choice', async () => {
  let reads = 0;
  let writes = 0;
  const levels = createVerbLevels('one', async (_path, body) => {
    if (!body) return { totals, items: ++reads === 1 ? [] : [parler] };
    if (++writes === 1) throw new ApplicationRequestError(409);
    assert.deepEqual(body, { verbId: parler.verbId, level: 'known', expectedRevision: 1 });
    return { ...parler, level: 'known', revision: 2 };
  });
  await levels.load();
  await levels.set(parler.verbId, 'learn');
  assert.equal(writes, 1);
  assert.equal(levels.getSnapshot().changes.get(parler.verbId), 'conflict');
  assert.deepEqual(levels.getSnapshot().ratings.get(parler.verbId), parler);
  await levels.set(parler.verbId, 'known');
  assert.equal(levels.getSnapshot().changes.size, 0);
  assert.equal(levels.getSnapshot().ratings.get(parler.verbId)?.level, 'known');
});

test('malformed reads and unrelated acknowledgements cannot award a level or affect another account', async () => {
  const responses = [{ totals, items: [parler, parler] }, { totals, items: [{ ...parler, level: 'invalid' }] },
    { totals, items: [] }, { ...parler, verbId: 'fr-choisir' }, { totals, items: [] }];
  const first = createVerbLevels('first', async () => responses.shift());
  const second = createVerbLevels('second', async () => ({ totals, items: [parler] }));
  await first.load();
  assert.equal(first.getSnapshot().readFailed, true);
  await first.set(parler.verbId, 'known');
  await first.refresh();
  assert.equal(first.getSnapshot().readFailed, true);
  await first.refresh();
  assert.equal(first.getSnapshot().readFailed, false);
  await Promise.all([first.set(parler.verbId, 'review'), second.load()]);
  assert.equal(first.getSnapshot().changes.get(parler.verbId), 'failed');
  assert.equal(first.getSnapshot().ratings.size, 0);
  assert.deepEqual(second.getSnapshot().ratings.get(parler.verbId), parler);
});
