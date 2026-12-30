import test from 'node:test';
import assert from 'node:assert/strict';
import { databaseConnection } from '../server/data/connection';

const env = { LEARNING_DATABASE_CA_FILE: '/run/database/ca.crt', LEARNING_RUNTIME_ROLE: 'lessons_app',
  LEARNING_DATABASE_URL: 'postgresql://lessons_app@db.example.invalid/course' };

test('remote runtime and migration connections verify the server and use distinct identities', () => {
  const owner = { ...env, LEARNING_DATABASE_URL: 'postgresql://owner@db.example.invalid/course' };
  const runtime = new URL(databaseConnection(env, 'runtime'));
  const migration = new URL(databaseConnection(owner, 'migration'));
  for (const url of [runtime, migration]) {
    assert.equal(url.searchParams.get('sslmode'), 'verify-full');
    assert.equal(url.searchParams.get('sslrootcert'), env.LEARNING_DATABASE_CA_FILE);
  }
  assert.throws(() => databaseConnection(env, 'migration'), /role/);
  assert.throws(() => databaseConnection(owner, 'runtime'), /role/);
  assert.throws(() => databaseConnection({ ...env, LEARNING_RUNTIME_ROLE: undefined }, 'runtime'), /role/);
  assert.throws(() => databaseConnection({ ...env, LEARNING_RUNTIME_ROLE: 'public' }, 'migration'), /role/);
  assert.throws(() => databaseConnection({ ...env, LEARNING_DATABASE_CA_FILE: undefined }, 'runtime'), /TLS/);
  assert.throws(() => databaseConnection({ ...env, LEARNING_DATABASE_CA_FILE: 'relative.pem' }, 'runtime'), /TLS/);
  assert.throws(() => databaseConnection({ ...env, NODE_TLS_REJECT_UNAUTHORIZED: '0' }, 'runtime'), /TLS/);
  for (const option of ['sslmode=disable', 'ssl=0', 'user=owner', 'sslrootcert=other']) {
    assert.throws(() => databaseConnection({ ...env, LEARNING_DATABASE_URL: env.LEARNING_DATABASE_URL + '?' + option }, 'runtime'), /TLS/);
  }
});

test('loopback development still works without a database certificate and errors omit connection secrets', () => {
  const local = 'postgresql://127.0.0.1:5532/p2_test';
  assert.equal(databaseConnection({ LEARNING_DATABASE_URL: local }, 'migration'), local);
  assert.throws(() => databaseConnection({ LEARNING_DATABASE_URL: local + '?host=other.invalid' }, 'runtime'), /TLS/);
  assert.throws(() => databaseConnection({ LEARNING_DATABASE_URL: 'malformed-with-private-content' }, 'migration'),
    { message: 'Invalid database configuration.' });
});
