import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { DEFAULT_SETTINGS, PORTUGUESE_TENSES } from '../src/contracts';
import { TUTOR_VOICES } from '../src/foundation/live-model';
import { createLearnerPreferencesRepository, validateLearnerPreferences } from '../server/accounts/preferences';
import { createLearningHttpHandler, type LearningHttpServices } from '../server/learning-http';
import { RepositoryError } from '../server/data/database';

test('account preferences require the complete exact schema and reject extra fields or coercible modes', () => {
  assert.deepEqual(validateLearnerPreferences(DEFAULT_SETTINGS), DEFAULT_SETTINGS);
  const { theme: _theme, ...missingTheme } = DEFAULT_SETTINGS;
  void _theme;
  for (const value of [null, [], missingTheme, { ...DEFAULT_SETTINGS, theme: undefined },
    { ...DEFAULT_SETTINGS, untimedHelp: undefined }, { ...DEFAULT_SETTINGS, sentenceTense: undefined },
    { ...DEFAULT_SETTINGS, role: 'administrator' }, { ...DEFAULT_SETTINGS, schemaVersion: 2 },
    { ...DEFAULT_SETTINGS, helpEnabled: 'true' }, { ...DEFAULT_SETTINGS, theme: 'sepia' },
    { ...DEFAULT_SETTINGS, preferredMode: ['sentence'] }, { ...DEFAULT_SETTINGS, sentenceTense: 'future-unknown' },
    { ...DEFAULT_SETTINGS, difficulty: { grammar: 1, vocabulary: 1, secret: true } },
    { ...DEFAULT_SETTINGS, difficulty: { grammar: 0, vocabulary: 1 } }]) {
    assert.throws(() => validateLearnerPreferences(value), /invalid-input/);
  }
  const copy = validateLearnerPreferences(DEFAULT_SETTINGS);
  assert.notEqual(copy, DEFAULT_SETTINGS); assert.notEqual(copy.difficulty, DEFAULT_SETTINGS.difficulty);
});

const origin = 'http://127.0.0.1:5174';
test('only signed-in students can opt into their own preferences alongside the current account', async () => {
  let role = 'student'; let available = true;
  const identity = { userId: 'owner' };
  const preferences = { settings: DEFAULT_SETTINGS, revision: 5 };
  const calls: unknown[] = [];
  const handler = createLearningHttpHandler({
    origin, allowRequest: async () => true, auth: { identity: async () => identity },
    accounts: { me: async () => ({ id: identity.userId, role }) },
    preferences: { read: async (actor: unknown) => {
      calls.push(actor);
      if (!available) throw new Error('Unavailable');
      return preferences;
    } },
  } as unknown as LearningHttpServices);
  const read = async (include: boolean) => {
    const response = await handler(new Request(origin + '/api/me', { headers: include ? { 'x-learning-preferences': 'include' } : {} }), '127.0.0.1');
    assert.equal(response?.headers.get('cache-control'), 'private, no-store');
    return response!.json();
  };
  assert.deepEqual(await read(false), { id: 'owner', role });
  assert.deepEqual(await read(true), { id: 'owner', role, preferences });
  available = false;
  assert.deepEqual(await read(true), { id: 'owner', role });
  role = 'professor';
  assert.deepEqual(await read(true), { id: 'owner', role });
  assert.deepEqual(calls, [identity, identity]);
});

test('preferences HTTP preserves authenticated identity, origin guards, body bounds and revision conflicts', async () => {
  let authenticated = true; let stale = false; const calls: unknown[] = [];
  const preferences = {
    read: async (identity: unknown) => { calls.push(['read', identity]); return { settings: null, revision: 0 }; },
    update: async (identity: unknown, input: unknown) => {
      calls.push(['update', identity, input]); if (stale) throw new RepositoryError('conflict');
      return { settings: DEFAULT_SETTINGS, revision: 1 };
    },
  };
  const services = { origin, allowRequest: async () => true, preferences,
    auth: { identity: async () => { if (!authenticated) throw new RepositoryError('unauthenticated'); return { userId: 'canonical-actor' }; } },
  } as unknown as LearningHttpServices;
  const handler = createLearningHttpHandler(services);
  const request = (input?: unknown, headers: Record<string, string> = {}) => handler(new Request(origin + '/api/learning/preferences', input === undefined ? { headers } : {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(input),
  }), '127.0.0.1');
  const initial = await request(); assert.equal(initial?.status, 200);
  assert.equal(initial?.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await initial?.json(), { settings: null, revision: 0 });
  assert.deepEqual(calls.at(-1), ['read', { userId: 'canonical-actor' }]);
  const input = { settings: DEFAULT_SETTINGS, expectedRevision: 0 };
  assert.equal((await request(input, { origin: 'https://other.invalid' }))?.status, 403);
  assert.equal((await request(input, { 'content-type': 'text/plain' }))?.status, 415);
  assert.equal((await request({ settings: 'x'.repeat(5000), expectedRevision: 0 }))?.status, 400);
  assert.equal(calls.length, 1);
  assert.equal((await request(input))?.status, 200);
  assert.deepEqual(calls.at(-1), ['update', { userId: 'canonical-actor' }, input]);
  stale = true; assert.equal((await request(input))?.status, 409);
  authenticated = false; const before = calls.length;
  assert.equal((await request())?.status, 401); assert.equal((await request(input))?.status, 401); assert.equal(calls.length, before);
});

const database = process.env.P2_DISPOSABLE_DATABASE_URL;
const isolated = { skip: !database };
async function fixture() {
  assert.ok(database); const url = new URL(database);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname) && url.pathname === '/p2_test');
  const admin = new Pool({ connectionString: database }); const guard = await admin.connect();
  await guard.query("SELECT pg_advisory_lock(hashtextextended('p2-disposable-fixture',0))");
  const schema = `preferences_${randomUUID().replaceAll('-', '')}`; await admin.query(`CREATE SCHEMA ${schema}`);
  const pool = new Pool({ connectionString: database, options: `-c search_path=${schema}` });
  for (const name of ['p2-learning', 'account-preferences']) await pool.query(await readFile(new URL(`../server/data/migrations/${name}.sql`, import.meta.url), 'utf8'));
  await pool.query("INSERT INTO learning_users(id,role) VALUES ('student','student'),('other','student'),('professor','professor'),('administrator','administrator')");
  return { pool, repository: createLearnerPreferencesRepository(pool), cleanup: async () => {
    await pool.end(); await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await guard.query("SELECT pg_advisory_unlock(hashtextextended('p2-disposable-fixture',0))"); guard.release(); await admin.end();
  } };
}

test('preferences accept every built-in Live voice and reject invalid audio settings without coercion', () => {
  assert.equal(new Set(TUTOR_VOICES).size, 38);
  for (const voice of TUTOR_VOICES) {
    const settings = { ...DEFAULT_SETTINGS, tutorVoice: voice, readingVoice: voice, situationVoice: voice, oneVoice: false, readingSpeed: 'normal' };
    assert.deepEqual(validateLearnerPreferences(settings), settings);
  }
  for (const patch of [{ tutorVoice: 'auto' }, { tutorVoice: 'device' }, { tutorVoice: 'Compás' },
    { tutorVoice: '__proto__' }, { readingVoice: 'auto' }, { readingVoice: ['brise'] }, { situationVoice: 'device' },
    { situationVoice: { name: 'sillage' } }, { situationVoice: null }, { readingSpeed: 0.75 }, { oneVoice: 'true' }]) {
    assert.throws(() => validateLearnerPreferences({ ...DEFAULT_SETTINGS, ...patch }), /invalid-input/);
  }
});

test('legacy preference writes retain saved voice choices, and explicit resets and account boundaries persist', isolated, async () => {
  const f = await fixture();
  const identity = { userId: 'student' };
  try {
    const choices = { tutorVoice: 'compas', readingVoice: 'sillage', situationVoice: 'nuri', oneVoice: true, readingSpeed: 'slow' };
    await f.repository.update(identity, { settings: { ...DEFAULT_SETTINGS, ...choices }, expectedRevision: 0 });
    const legacy = { ...DEFAULT_SETTINGS, theme: 'dark' };
    await f.repository.update(identity, { settings: legacy, expectedRevision: 1 });
    assert.deepEqual(await f.repository.read(identity), { settings: { ...legacy, ...choices }, revision: 2 });
    const reset = { ...legacy, tutorVoice: 'calandria', readingVoice: 'device', situationVoice: 'auto', oneVoice: false, readingSpeed: 'normal' };
    await f.repository.update(identity, { settings: reset, expectedRevision: 2 });
    assert.deepEqual(await f.repository.read(identity), { settings: reset, revision: 3 });
    assert.deepEqual(await f.repository.read({ userId: 'other' }), { settings: null, revision: 0 });
  } finally { await f.cleanup(); }
});

test('preferences persist all fields for each enabled actor and remain isolated across accounts', isolated, async () => {
  const f = await fixture();
  try {
    const settings = { ...DEFAULT_SETTINGS, theme: 'dark' as const, helpEnabled: true, untimedHelp: true,
      difficulty: { grammar: 3 as const, vocabulary: 2 as const }, preferredMode: 'sentence' as const, sentenceTense: 'past-perfect' as const };
    for (const userId of ['student', 'professor', 'administrator']) {
      assert.deepEqual(await f.repository.read({ userId }), { settings: null, revision: 0 });
      assert.deepEqual(await f.repository.update({ userId }, { settings, expectedRevision: 0 }), { settings, revision: 1 });
      assert.deepEqual(await createLearnerPreferencesRepository(f.pool).read({ userId }), { settings, revision: 1 });
    }
    assert.deepEqual(await f.repository.read({ userId: 'other' }), { settings: null, revision: 0 });
    assert.equal((await f.pool.query('SELECT * FROM learning_user_preferences')).rowCount, 3);
  } finally { await f.cleanup(); }
});

test('concurrent first and subsequent preference writes accept one revision without losing the winner', isolated, async () => {
  const f = await fixture(); const identity = { userId: 'student' };
  try {
    const first = { ...DEFAULT_SETTINGS, theme: 'dark' as const };
    const second = { ...DEFAULT_SETTINGS, helpEnabled: true };
    for (const expectedRevision of [0, 1]) {
      const results = await Promise.allSettled([
        f.repository.update(identity, { settings: first, expectedRevision }),
        f.repository.update(identity, { settings: second, expectedRevision }),
      ]);
      const winners = results.filter(result => result.status === 'fulfilled');
      const losers = results.filter(result => result.status === 'rejected');
      assert.equal(winners.length, 1); assert.equal(losers.length, 1);
      assert.match(losers[0]!.reason.message, /conflict/);
      assert.deepEqual(await f.repository.read(identity), winners[0]!.value);
      assert.equal(winners[0]!.value.revision, expectedRevision + 1);
    }
    assert.equal((await f.pool.query('SELECT * FROM learning_user_preferences')).rowCount, 1);
  } finally { await f.cleanup(); }
});

test('invalid, disabled and cross-account preference changes cannot mutate persisted values', isolated, async () => {
  const f = await fixture(); const identity = { userId: 'student' };
  try {
    await f.repository.update(identity, { settings: DEFAULT_SETTINGS, expectedRevision: 0 });
    for (const input of [{ settings: DEFAULT_SETTINGS, expectedRevision: 1, userId: 'other' },
      { settings: DEFAULT_SETTINGS, expectedRevision: -1 }, { settings: DEFAULT_SETTINGS, expectedRevision: 0.5 },
      { settings: DEFAULT_SETTINGS, expectedRevision: Number.MAX_SAFE_INTEGER },
      { settings: null, expectedRevision: 1 }, { settings: { ...DEFAULT_SETTINGS, password: 'not-accepted' }, expectedRevision: 1 }]) {
      assert.throws(() => f.repository.update(identity, input), /invalid-input/);
    }
    assert.deepEqual(await f.repository.read(identity), { settings: DEFAULT_SETTINGS, revision: 1 });
    assert.deepEqual(await f.repository.read({ userId: 'other' }), { settings: null, revision: 0 });
    await f.pool.query("UPDATE learning_users SET disabled=true WHERE id='student'");
    await assert.rejects(f.repository.read(identity), /forbidden/);
    await assert.rejects(f.repository.update(identity, { settings: DEFAULT_SETTINGS, expectedRevision: 1 }), /forbidden/);
    await assert.rejects(f.repository.read({ userId: 'missing' }), /forbidden/);
    await assert.rejects(f.repository.update({ userId: 'missing' }, { settings: DEFAULT_SETTINGS, expectedRevision: 0 }), /forbidden/);
    assert.equal((await f.pool.query("SELECT revision FROM learning_user_preferences WHERE user_id='student'")).rows[0].revision, 1);
  } finally { await f.cleanup(); }
});


test('legacy account preferences adopt English and French selection remains an exact validated preference', () => {
  const { learningLanguage: _language, ...legacy } = DEFAULT_SETTINGS;
  assert.equal(validateLearnerPreferences(legacy).learningLanguage, 'en');
  assert.equal(validateLearnerPreferences({ ...DEFAULT_SETTINGS, learningLanguage: 'fr' }).learningLanguage, 'fr');
  assert.throws(() => validateLearnerPreferences({ ...DEFAULT_SETTINGS, learningLanguage: 'de' }), /invalid-input/);
});


test('French preferences survive repository recreation and legacy account snapshots remain readable', isolated, async () => {
  const f = await fixture(); const identity = { userId: 'student' };
  try {
    const { learningLanguage: _language, ...legacy } = DEFAULT_SETTINGS;
    await f.pool.query('INSERT INTO learning_user_preferences(user_id,revision,settings) VALUES ($1,1,$2)', [identity.userId, JSON.stringify(legacy)]);
    assert.equal((await f.repository.read(identity)).settings?.learningLanguage, 'en');
    const settings = { ...DEFAULT_SETTINGS, learningLanguage: 'fr' as const };
    assert.deepEqual(await f.repository.update(identity, { settings, expectedRevision: 1 }), { settings, revision: 2 });
    assert.deepEqual(await createLearnerPreferencesRepository(f.pool).read(identity), { settings, revision: 2 });
    await assert.rejects(f.repository.update(identity, { settings: DEFAULT_SETTINGS, expectedRevision: 1 }), /conflict/);
    assert.equal((await f.repository.read(identity)).settings?.learningLanguage, 'fr');
  } finally { await f.cleanup(); }
});

test('all Portuguese filters and the conversation preference survive PostgreSQL reads across revisions', isolated, async () => {
  const f = await fixture();
  const identity = { userId: 'student' };
  try {
    for (const [expectedRevision, sentenceTense] of PORTUGUESE_TENSES.entries()) {
      const settings = { ...DEFAULT_SETTINGS, learningLanguage: 'pt', preferredMode: 'situations', sentenceTense };
      await f.repository.update(identity, { settings, expectedRevision });
      assert.deepEqual(await createLearnerPreferencesRepository(f.pool).read(identity), { settings, revision: expectedRevision + 1 });
    }
    const before = await f.repository.read(identity);
    const invalid = { ...before.settings, learningLanguage: 'pt-BR' };
    assert.throws(() => f.repository.update(identity, { settings: invalid, expectedRevision: before.revision }), /invalid-input/);
    assert.deepEqual(await f.repository.read(identity), before);
  } finally { await f.cleanup(); }
});

test('account preferences accept only supported icon IDs and normalize missing legacy icons to duo', () => {
  const { appIcon, ...legacy } = DEFAULT_SETTINGS;
  assert.equal(appIcon, 'duo');
  assert.deepEqual(validateLearnerPreferences(legacy), DEFAULT_SETTINGS);
  const { learningLanguage: _language, ...original } = legacy;
  assert.deepEqual(validateLearnerPreferences(original), DEFAULT_SETTINGS);
  for (const icon of ['duo', 'pipo', 'orbita', 'lucero', 'librito', 'eco', 'brote', 'comillas', 'michi', 'vuelo']) {
    const value = { ...legacy, appIcon: icon };
    assert.deepEqual(validateLearnerPreferences(value), value);
  }
  for (const invalid of ['unknown', 'https://example.invalid/icon.svg', 'data:image/png;base64,AA==', ['duo'], null]) {
    assert.throws(() => validateLearnerPreferences({ ...legacy, appIcon: invalid }), /invalid-input/);
  }
});

test('legacy writes preserve each saved app icon while an explicit duo resets only the current account', isolated, async () => {
  const f = await fixture();
  const learner = { userId: 'student' };
  const other = { userId: 'other' };
  const { appIcon: _icon, ...legacy } = DEFAULT_SETTINGS;
  try {
    await f.pool.query('INSERT INTO learning_user_preferences(user_id,revision,settings) VALUES ($1,1,$2)', [learner.userId, JSON.stringify(legacy)]);
    assert.deepEqual(await f.repository.read(learner), { settings: DEFAULT_SETTINGS, revision: 1 });
    assert.deepEqual(await f.repository.update(other, { settings: legacy, expectedRevision: 0 }), { settings: DEFAULT_SETTINGS, revision: 1 });
    const selected = { ...DEFAULT_SETTINGS, appIcon: 'orbita' };
    const independent = { ...DEFAULT_SETTINGS, appIcon: 'eco' };
    await f.repository.update(learner, { settings: selected, expectedRevision: 1 });
    await f.repository.update(other, { settings: independent, expectedRevision: 1 });

    const repository = createLearnerPreferencesRepository(f.pool);
    assert.deepEqual(await repository.read(learner), { settings: selected, revision: 2 });
    const oldClient = { ...legacy, theme: 'dark' };
    const merged = { settings: { ...selected, theme: 'dark' }, revision: 3 };
    assert.deepEqual(await repository.update(learner, { settings: oldClient, expectedRevision: 2 }), merged);
    await assert.rejects(repository.update(learner, { settings: legacy, expectedRevision: 2 }), /conflict/);
    assert.deepEqual(await f.repository.read(learner), merged);

    const reset = { ...oldClient, appIcon: 'duo' };
    await repository.update(learner, { settings: reset, expectedRevision: 3 });
    assert.deepEqual(await f.repository.read(learner), { settings: reset, revision: 4 });
    assert.deepEqual(await f.repository.read(other), { settings: independent, revision: 2 });
  } finally { await f.cleanup(); }
});

const beforeSounds = {
  schemaVersion: 1, learningLanguage: 'en', helpEnabled: false, untimedHelp: false,
  difficulty: { grammar: 1, vocabulary: 1 }, preferredMode: 'verb-image', sentenceTense: 'all',
  theme: 'system', appIcon: 'duo',
};

test('v1 accounts default missing sound fields and validate each explicit value without coercion', () => {
  assert.deepEqual(validateLearnerPreferences(beforeSounds), DEFAULT_SETTINGS);
  for (const soundPack of ['bubble', 'paper', 'pebble', 'puff', 'spring', 'click', 'switch', 'snap', 'slide', 'pixel']) {
    for (const soundVolume of [0, 100]) {
      const value = { ...DEFAULT_SETTINGS, soundEnabled: true, soundPack, soundVolume, notificationSounds: false };
      assert.deepEqual(validateLearnerPreferences(value), value);
    }
  }
  for (const invalid of [
    { soundEnabled: null }, { soundEnabled: 'false' }, { soundPack: null }, { soundPack: ['bubble'] },
    { soundPack: 'https://example.invalid/other.wav' }, { soundVolume: null }, { soundVolume: '60' },
    { soundVolume: -1 }, { soundVolume: 101 }, { soundVolume: 1.5 }, { navigationSounds: null },
    { navigationSounds: 0 }, { notificationSounds: null }, { notificationSounds: 'true' },
  ]) {
    assert.throws(() => validateLearnerPreferences({ ...beforeSounds, ...invalid }), /invalid-input/);
  }
});

test('v1 writes preserve omitted sound fields while explicit defaults reset the saved choices', isolated, async () => {
  const f = await fixture();
  const identity = { userId: 'student' };
  try {
    await f.pool.query('INSERT INTO learning_user_preferences(user_id,revision,settings) VALUES ($1,1,$2)',
      [identity.userId, JSON.stringify(beforeSounds)]);
    assert.deepEqual(await f.repository.read(identity), { settings: DEFAULT_SETTINGS, revision: 1 });
    const selected = { ...DEFAULT_SETTINGS, soundEnabled: true, soundPack: 'spring', soundVolume: 85,
      navigationSounds: false, notificationSounds: false };
    await f.repository.update(identity, { settings: selected, expectedRevision: 1 });
    const legacy = { ...beforeSounds, theme: 'dark' };
    const merged = { ...selected, theme: 'dark' };
    assert.deepEqual(await f.repository.update(identity, { settings: legacy, expectedRevision: 2 }),
      { settings: merged, revision: 3 });
    const repository = createLearnerPreferencesRepository(f.pool);
    assert.deepEqual(await repository.read(identity), { settings: merged, revision: 3 });
    await repository.update(identity, { settings: { ...legacy, soundVolume: 0 }, expectedRevision: 3 });
    assert.deepEqual(await repository.read(identity), { settings: { ...merged, soundVolume: 0 }, revision: 4 });
    const reset = { ...DEFAULT_SETTINGS, theme: 'dark' };
    await repository.update(identity, { settings: reset, expectedRevision: 4 });
    assert.deepEqual(await repository.read(identity), { settings: reset, revision: 5 });
  } finally { await f.cleanup(); }
});
