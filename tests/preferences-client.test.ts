import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS } from '../src/contracts';
import { ApplicationRequestError, createApplicationClient } from '../src/platform/application-client';

test('only the matching account opening consumes its bundled preferences once', async () => {
  let actor = 'first';
  let reads = 0;
  const client = createApplicationClient(async (path, init) => {
    if (path === '/api/me') {
      assert.equal(new Headers(init?.headers).get('x-learning-preferences'), 'include');
      return Response.json({ id: actor, role: 'student', capabilities: { granted: [] },
        preferences: { revision: actor === 'first' ? 1 : 2, settings: DEFAULT_SETTINGS } });
    }
    assert.equal(path, '/api/learning/preferences');
    reads++;
    return Response.json({ revision: 3, settings: DEFAULT_SETTINGS });
  });
  const first = await client.openAccount();
  actor = 'second';
  const second = await client.openAccount();
  const signal = new AbortController().signal;
  await assert.rejects(second.preferences.read(AbortSignal.abort()), { name: 'AbortError' });
  assert.equal((await second.preferences.read(signal)).revision, 2);
  assert.equal((await first.preferences.read(signal)).revision, 1);
  assert.equal(reads, 0);
  assert.equal((await second.preferences.read(signal)).revision, 3);
  assert.equal(reads, 1);
});

test('old servers and invalid embedded preferences fall back to the independent validated read', async () => {
  for (const extra of [{}, { preferences: { settings: null, revision: 1 } }, { preferences: false }]) {
    const client = createApplicationClient(async path => Response.json(path === '/api/me'
      ? { id: 'student', role: 'student', capabilities: { granted: [] }, ...extra }
      : { settings: DEFAULT_SETTINGS, revision: 9 }));
    const account = await client.openAccount();
    assert.equal((await account.preferences.read(new AbortController().signal)).revision, 9);
  }
});

test('preferences use authenticated own-account transport and preserve revision conflicts', async () => {
  const signal = new AbortController().signal;
  const requests: RequestInit[] = [];
  const client = createApplicationClient(async (path, init) => {
    assert.equal(path, '/api/learning/preferences');
    assert.equal(init?.credentials, 'same-origin'); assert.equal(init?.cache, 'no-store');
    assert.equal(init?.signal, signal); requests.push(init!);
    return init?.method === 'POST' ? Response.json({}, { status: 409 }) : Response.json({ settings: null, revision: 0 });
  });
  assert.deepEqual(await client.preferences.read(signal), { settings: null, revision: 0 });
  const input = { settings: DEFAULT_SETTINGS, expectedRevision: 2 };
  await assert.rejects(client.preferences.update(input, signal), error => error instanceof ApplicationRequestError && error.status === 409);
  assert.deepEqual(JSON.parse(String(requests[1]?.body)), input);
});

test('preferences reject malformed server snapshots before they can update the device cache', async () => {
  for (const value of [{ settings: null, revision: 3 }, { settings: DEFAULT_SETTINGS, revision: 0 },
    { settings: DEFAULT_SETTINGS, revision: -1 }, { settings: DEFAULT_SETTINGS, revision: 1.2 },
    { settings: { ...DEFAULT_SETTINGS, preferredMode: ['sentence'] }, revision: 1 },
    { settings: { ...DEFAULT_SETTINGS, difficulty: { grammar: 4, vocabulary: 1 } }, revision: 1 }]) {
    const client = createApplicationClient(async () => Response.json(value));
    await assert.rejects(client.preferences.read(new AbortController().signal), /Invalid preferences response/);
  }
  const client = createApplicationClient(async () => Response.json({ settings: DEFAULT_SETTINGS, revision: 1 }));
  assert.deepEqual(await client.preferences.read(new AbortController().signal), { settings: DEFAULT_SETTINGS, revision: 1 });
});
