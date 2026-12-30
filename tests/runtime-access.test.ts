import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Pool } from 'pg';
import { MIGRATIONS } from '../server/data/migrations';
import { grantRuntimeAccess } from '../server/data/runtime-access';

const database = process.env.P2_DISPOSABLE_DATABASE_URL;

test('runtime privileges stay bounded on fresh and repeated grants', { skip: !database }, async t => {
  assert.ok(database);
  const url = new URL(database);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname) && url.pathname === '/p2_test' && !url.search);
  const pool = new Pool({ connectionString: database });
  const client = await pool.connect();
  const role = 'p2_runtime_' + randomUUID().replaceAll('-', '');
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('p2-disposable-fixture',0))");
    assert.equal((await client.query('SELECT current_database() AS name')).rows[0].name, 'p2_test');
    const eligible = await client.query(`SELECT rolsuper AND NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public'
    ) AS isolated FROM pg_roles WHERE rolname=current_user`);
    if (!eligible.rows[0].isolated) return t.skip('requires an empty, disposable administrator fixture');
    // Keep all objects and role changes inside this transaction, including on failure.
    await client.query('SET LOCAL search_path = public');
    await client.query('CREATE TABLE learning_schema_versions (version text PRIMARY KEY, digest text NOT NULL)');
    for (const migration of MIGRATIONS) await client.query(await readFile(migration.source, 'utf8'));
    await client.query('CREATE ROLE ' + role + ' LOGIN');
    await client.query('REVOKE ALL ON DATABASE p2_test FROM PUBLIC');
    await client.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
    await client.query('GRANT CONNECT ON DATABASE p2_test TO ' + role);
    await assert.rejects(grantRuntimeAccess(client, 'public'), /Invalid runtime role/);
    await client.query('GRANT CREATE ON SCHEMA public TO ' + role);
    await assert.rejects(grantRuntimeAccess(client, role), /Unexpected runtime database privileges/);
    await client.query('REVOKE CREATE ON SCHEMA public FROM ' + role);
    await grantRuntimeAccess(client, role);
    await client.query('GRANT UPDATE ON learning_schema_versions TO ' + role);
    await grantRuntimeAccess(client, role);
    await client.query('SET LOCAL ROLE ' + role);
    const summary = await client.query(`SELECT
      count(*) FILTER (WHERE relowner = current_user::regrole)::int AS owned,
      count(*) FILTER (WHERE has_table_privilege(oid, 'INSERT'))::int AS inserts,
      count(*) FILTER (WHERE has_table_privilege(oid, 'UPDATE'))::int AS updates,
      count(*) FILTER (WHERE has_table_privilege(oid, 'TRUNCATE,TRIGGER,REFERENCES'))::int AS extra,
      array_agg(relname::text ORDER BY relname) FILTER (WHERE has_table_privilege(oid, 'DELETE')) AS deletes,
      has_table_privilege('learning_schema_versions','SELECT') AS read_versions,
      has_table_privilege('learning_schema_versions','INSERT,UPDATE,DELETE') AS write_versions,
      has_table_privilege('verification','SELECT') AS read_verification,
      has_schema_privilege('public','CREATE') AS schema_create
      FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r'`);
    assert.deepEqual(summary.rows[0], { owned: 0, inserts: 26, updates: 16, extra: 0,
      deletes: ['learning_credential_links', 'rateLimit', 'session'], read_versions: true,
      write_versions: false, read_verification: false, schema_create: false });
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await pool.end();
  }
});
