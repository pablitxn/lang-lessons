import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { FRENCH_VERBS, PORTUGUESE_VERBS, VERBS } from '../src/content/verbs';
import { createVerbLevelsRepository } from '../server/accounts/verb-levels';
import { RepositoryError } from '../server/data/database';
import { createLearningHttpHandler, type LearningHttpServices } from '../server/learning-http';

const totals = { en: VERBS.length, fr: FRENCH_VERBS.length, pt: PORTUGUESE_VERBS.length };
const change = { verbId: 'fr-apprendre', level: 'learn', expectedRevision: 0 };
const saved = { verbId: change.verbId, level: change.level, revision: 1 };

test('verb level requests bind the account header to the signed-in student before reading or writing', async () => {
  const origin = 'http://127.0.0.1:5174';
  const identity = { userId: 'student/é+1' };
  const account = encodeURIComponent(identity.userId);
  const calls: unknown[] = [];
  let signedIn = true;
  let stale = false;
  const handler = createLearningHttpHandler({
    origin, allowRequest: async () => true,
    auth: { identity: async () => {
      if (!signedIn) throw new RepositoryError('unauthenticated');
      return identity;
    } },
    verbLevels: {
      read: async (actor: unknown) => { calls.push(['read', actor]); return { totals, items: [saved] }; },
      update: async (actor: unknown, input: unknown) => {
        calls.push(['update', actor, input]);
        if (stale) throw new RepositoryError('conflict');
        return saved;
      },
    },
  } as unknown as LearningHttpServices);
  const request = (header: string | null, body?: string, extra: Record<string, string> = {}) => {
    const headers = new Headers({ origin, 'content-type': 'application/json', ...extra });
    if (header !== null) headers.set('x-learning-account', header);
    return handler(new Request(origin + '/api/learning/verb-levels',
      body === undefined ? { headers } : { method: 'POST', headers, body }), '127.0.0.1');
  };
  const body = JSON.stringify(change);
  for (const header of [null, 'other-student']) {
    assert.equal((await request(header))?.status, 403);
    assert.equal((await request(header, body))?.status, 403);
  }
  assert.equal((await request(account, body, { origin: 'https://other.invalid' }))?.status, 403);
  assert.equal((await request(account, body, { 'content-type': 'text/plain' }))?.status, 415);
  assert.equal((await request(account, body.padEnd(513)))?.status, 400);
  assert.equal((await request(account, '{'))?.status, 400);
  assert.equal(calls.length, 0);

  const read = await request(account);
  assert.ok(read);
  assert.equal(read.status, 200);
  assert.equal(read.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await read.json(), { totals, items: [saved] });
  const written = await request(account, body.padEnd(512));
  assert.ok(written);
  assert.equal(written.status, 200);
  assert.deepEqual(await written.json(), saved);
  assert.deepEqual(calls, [['read', identity], ['update', identity, change]]);
  stale = true;
  assert.equal((await request(account, body))?.status, 409);
  signedIn = false;
  assert.equal((await request(account))?.status, 401);
  assert.equal((await request(account, body))?.status, 401);
  assert.equal(calls.length, 3);
});

const database = process.env.P2_DISPOSABLE_DATABASE_URL;
const isolated = { skip: !database };
const policy = { grants: () => ['practice:own'] };
const student = { userId: 'student' };

async function fixture(t: TestContext) {
  assert.ok(database);
  const url = new URL(database);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname) && url.pathname === '/p2_test');
  const admin = new Pool({ connectionString: database });
  const guard = await admin.connect();
  const schema = `verb_levels_${randomUUID().replaceAll('-', '')}`;
  const pool = new Pool({ connectionString: database, options: `-c search_path=${schema}` });
  t.after(async () => {
    try {
      await pool.end();
      await guard.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    } finally {
      guard.release(true);
      await admin.end();
    }
  });
  await guard.query("SELECT pg_advisory_lock(hashtextextended('p2-disposable-fixture',0))");
  await guard.query(`CREATE SCHEMA ${schema}`);
  for (const name of ['p2-learning', 'verb-levels']) {
    await pool.query(await readFile(new URL(`../server/data/migrations/${name}.sql`, import.meta.url), 'utf8'));
  }
  await pool.query(`INSERT INTO learning_users(id,role) VALUES
    ('student','student'),('other','student'),('professor','professor'),('administrator','administrator')`);
  return { pool, repository: createVerbLevelsRepository(pool, policy) };
}

test('verb levels persist per student and verb across all languages without recording lesson activity', isolated, async t => {
  const { pool, repository } = await fixture(t);
  const other = { userId: 'other' };
  assert.deepEqual(await repository.read(student), { totals, items: [] });
  assert.deepEqual(await repository.update(student, change), saved);
  const english = await repository.update(student, { ...change, verbId: 'be', level: 'review' });
  const portuguese = await repository.update(student, { ...change, verbId: 'pt-aprender', level: 'known' });
  assert.deepEqual(portuguese, { verbId: 'pt-aprender', level: 'known', revision: 1 });
  assert.deepEqual(english, { verbId: 'be', level: 'review', revision: 1 });
  assert.deepEqual(await repository.read(other), { totals, items: [] });
  await repository.update(other, { ...change, level: 'known' });
  const reopened = createVerbLevelsRepository(pool, policy);
  const state = await reopened.read(student);
  assert.equal(state.items.length, 3);
  assert.deepEqual(state.items.find(item => item.verbId === change.verbId), saved);
  assert.deepEqual(state.items.find(item => item.verbId === 'be'), english);
  assert.deepEqual(state.items.find(item => item.verbId === 'pt-aprender'), portuguese);
  assert.deepEqual(await reopened.read(other), { totals, items: [{ ...saved, level: 'known' }] });
  assert.equal((await pool.query('SELECT 1 FROM learning_sessions')).rowCount, 0);
  assert.equal((await pool.query('SELECT 1 FROM learning_events')).rowCount, 0);
});

test('only one concurrent write succeeds and clearing a level still rejects stale revisions', isolated, async t => {
  const { repository } = await fixture(t);
  for (const expectedRevision of [0, 1]) {
    const results = await Promise.allSettled(['learn', 'known'].map(level =>
      repository.update(student, { ...change, level, expectedRevision })));
    const winners = results.filter(result => result.status === 'fulfilled');
    const losers = results.filter(result => result.status === 'rejected');
    assert.equal(winners.length, 1);
    assert.equal(losers.length, 1);
    assert.equal(losers[0]!.reason.code, 'conflict');
    assert.equal(winners[0]!.value.revision, expectedRevision + 1);
    assert.deepEqual((await repository.read(student)).items, [winners[0]!.value]);
  }
  const cleared = await repository.update(student, { ...change, level: null, expectedRevision: 2 });
  assert.deepEqual(cleared, { ...saved, level: null, revision: 3 });
  for (const expectedRevision of [0, 2]) {
    await assert.rejects(repository.update(student, { ...change, expectedRevision }), { code: 'conflict' });
  }
  assert.deepEqual((await repository.read(student)).items, [cleared]);
  assert.deepEqual(await repository.update(student, { ...change, expectedRevision: 3 }), { ...saved, revision: 4 });
});

test('verb levels reject unknown verbs, forged accounts and malformed updates before accessing storage', async t => {
  const pool = new Pool();
  t.after(() => pool.end());
  const connect = t.mock.method(pool, 'connect', () => { throw new Error('Unexpected database access'); });
  const repository = createVerbLevelsRepository(pool, policy);
  for (const input of [
    null, [], { verbId: change.verbId, expectedRevision: 0 }, { ...change, userId: 'other' },
    { ...change, verbId: 'fr-unlisted' }, { ...change, verbId: 'pt-apprendre' }, { ...change, verbId: 'apprendre' }, { ...change, verbId: ['be'] },
    { ...change, level: 'mastered' }, { ...change, level: ['review'] }, { ...change, level: false },
    { ...change, expectedRevision: -1 }, { ...change, expectedRevision: 0.5 }, { ...change, expectedRevision: '0' },
    { ...change, expectedRevision: 2_147_483_647 },
  ]) {
    await assert.rejects(repository.update(student, input), { code: 'invalid-input' });
  }
  assert.equal(connect.mock.callCount(), 0);
});

test('verb levels require both an enabled student account and practice access', isolated, async t => {
  const { repository, pool } = await fixture(t);
  const denied = createVerbLevelsRepository(pool, { grants: () => [] });
  await assert.rejects(denied.read(student), { code: 'forbidden' });
  await assert.rejects(denied.update(student, change), { code: 'forbidden' });
  // Even an overly broad capability policy cannot authorize a staff account.
  for (const userId of ['professor', 'administrator', 'missing']) {
    await assert.rejects(repository.read({ userId }), { code: 'forbidden' });
    await assert.rejects(repository.update({ userId }, change), { code: 'forbidden' });
  }
  await repository.update(student, change);
  await pool.query("UPDATE learning_users SET disabled=true WHERE id='student'");
  await assert.rejects(repository.read(student), { code: 'forbidden' });
  await assert.rejects(repository.update(student, { ...change, level: null, expectedRevision: 1 }), { code: 'forbidden' });
  await pool.query("UPDATE learning_users SET disabled=false WHERE id='student'");
  assert.deepEqual((await repository.read(student)).items, [saved]);
});
