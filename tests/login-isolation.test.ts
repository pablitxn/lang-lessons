import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { hashPassword } from 'better-auth/crypto';
import { createAuthAdapter } from '../server/auth/better-auth';
import { admitSignIn } from '../server/auth/sign-in-limit';
import { migrateLearningDatabase } from '../server/data/migrations';

const database = process.env.P2_DISPOSABLE_DATABASE_URL;
const origin = 'https://lessons.example.invalid';
const policy = { sessionExpiresIn: 3600, sessionUpdateAge: 300, sessionFreshAge: 300,
  minPasswordLength: 12, maxPasswordLength: 128, allowRememberMe: false, refreshSessions: false,
  rateLimitWindow: 60, rateLimitMax: 1 };

test('separate students at the same proxy get independent login windows across workers', { skip: !database }, async () => {
  assert.ok(database);
  const url = new URL(database);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname) && url.pathname === '/p2_test');
  const admin = new Pool({ connectionString: database });
  const guard = await admin.connect();
  const schema = 'p2_signin_' + randomUUID().replaceAll('-', '');
  const pool = new Pool({ connectionString: database, options: '-c search_path=' + schema });
  await guard.query("SELECT pg_advisory_lock(hashtextextended('p2-disposable-fixture',0))");
  try {
    await guard.query('CREATE SCHEMA ' + schema);
    await migrateLearningDatabase(pool);
    const config = { pool, origin, policy, secret: randomUUID() + randomUUID() };
    const password = randomUUID();
    const hash = await hashPassword(password);
    for (const id of ['one', 'two']) {
      await pool.query('INSERT INTO "user"(id,name,email,"emailVerified") VALUES ($1,$1,$2,true)', [id, id + '@example.invalid']);
      await pool.query(`INSERT INTO account(id,"accountId","providerId","userId",password,"updatedAt")
        VALUES ($1,$1,'credential',$1,$2,CURRENT_TIMESTAMP)`, [id, hash]);
      await pool.query("INSERT INTO learning_users(id,role) VALUES ($1,'student')", [id]);
    }
    const signIn = (email: string, peer = '127.0.0.1') => createAuthAdapter(config).handle(new Request(origin + '/api/auth/sign-in/email', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
    }), peer);
    const first = await signIn(' One@EXAMPLE.invalid ');
    assert.equal(first.status, 200);
    const blocked = await signIn('one@example.invalid', '::1');
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.get('retry-after'), '60');
    assert.equal(blocked.headers.has('set-cookie'), false);
    assert.deepEqual(await blocked.json(), { ok: false });
    assert.equal((await signIn('two@example.invalid')).status, 200);
    assert.equal((await pool.query('SELECT id FROM session')).rowCount, 2);

    const trial = { ...config, policy: { ...policy, rateLimitMax: 3 } };
    const results = await Promise.all(Array.from({ length: 8 }, () => admitSignIn(trial, 'unregistered@example.invalid')));
    assert.equal(results.filter(Boolean).length, 3);
    const counters = await pool.query('SELECT id,key,count FROM "rateLimit"');
    assert.equal(counters.rowCount, 3);
    assert.ok(counters.rows.every(row => row.id === row.key && /^ll-login-v1:[0-9a-f]{64}$/.test(row.key)));
    await pool.query('UPDATE "rateLimit" SET "lastRequest" = 0');
    assert.equal((await signIn('one@example.invalid')).status, 200);
    assert.equal((await pool.query('SELECT id FROM "rateLimit"')).rowCount, 1);
  } finally {
    await pool.end();
    await guard.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    await guard.query("SELECT pg_advisory_unlock(hashtextextended('p2-disposable-fixture',0))");
    guard.release();
    await admin.end();
  }
});
