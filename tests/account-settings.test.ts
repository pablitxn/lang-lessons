import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, type LearnerSettings } from '../src/contracts';
import { accountSettingsKey, createAccountSettings, type AccountSettingsApi, type AccountSettingsEnvelope } from '../src/platform/account-settings';
import { SETTINGS_KEY, loadSettings, parseSettings, saveSettings, type StoragePort } from '../src/platform/settings-store';
import { resolveVoices, type AppSettings } from '../src/foundation/voice-preferences';

class MemoryStorage implements StoragePort {
  data = new Map<string, string>();
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}
const settings = (patch: Partial<LearnerSettings> = {}): LearnerSettings => ({ ...DEFAULT_SETTINGS, difficulty: { ...DEFAULT_SETTINGS.difficulty }, ...patch });
const envelope = (value: LearnerSettings | null, revision = value === null ? 0 : 1): AccountSettingsEnvelope => ({ settings: value, revision });
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
function deferred<T>() {
  let resolve!: (value: T) => void; let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function fixture(initial: AccountSettingsEnvelope = envelope(settings())) {
  const storage = new MemoryStorage();
  let remote = initial;
  const reads: AbortSignal[] = [];
  const writes: { settings: LearnerSettings; expectedRevision: number; signal: AbortSignal }[] = [];
  const api: AccountSettingsApi = {
    async read(signal) { reads.push(signal); return remote; },
    async update(input, signal) {
      writes.push({ ...input, signal });
      assert.equal(input.expectedRevision, remote.revision);
      remote = envelope(input.settings, remote.revision + 1); return remote;
    },
  };
  return { storage, api, reads, writes, remote: () => remote, setRemote(value: AccountSettingsEnvelope) { remote = value; } };
}

test('a stale device cache with an absent pending voice cannot erase another device’s choice', async () => {
  const f = fixture({ settings: { ...settings(), tutorVoice: 'nira' }, revision: 1 });
  f.storage.setItem(accountSettingsKey('first'), JSON.stringify({
    version: 1, accountId: 'first', settings: settings(), dirty: ['tutorVoice'],
  }));
  const first = createAccountSettings({ accountId: 'first', api: f.api, storage: f.storage });
  await first.sync();
  assert.equal(first.getSnapshot().settings.tutorVoice, 'nira');
  assert.equal(f.writes.length, 0);
  first.dispose();
});

test('one voice follows the tutor without erasing the other choices, across reloads and language changes', async () => {
  const f = fixture();
  const open = (accountId: string) => createAccountSettings({ accountId, api: f.api, storage: f.storage });
  const first = open('first');
  await first.sync();
  const choices: AppSettings = { ...settings(), tutorVoice: 'gleam', readingVoice: 'sillage', situationVoice: 'halo', readingSpeed: 'slow' };
  first.update(choices);
  first.update({ ...choices, oneVoice: true });
  await first.sync();
  first.dispose();
  const again = open('first');
  assert.deepEqual(resolveVoices(again.getSnapshot().settings), { tutor: 'gleam', reading: 'gleam', situation: 'gleam', speed: 'slow' });
  again.update({ ...again.getSnapshot().settings, learningLanguage: 'fr', tutorVoice: 'brise' });
  await again.sync();
  assert.equal(resolveVoices(again.getSnapshot().settings).reading, 'brise');
  again.update({ ...again.getSnapshot().settings, oneVoice: false });
  await again.sync();
  assert.deepEqual(resolveVoices(again.getSnapshot().settings), { tutor: 'brise', reading: 'sillage', situation: 'halo', speed: 'slow' });
  again.dispose();
  const other = open('other');
  assert.deepEqual(resolveVoices(other.getSnapshot().settings), { tutor: 'calandria', reading: 'device', situation: 'auto', speed: 'normal' });
  other.dispose();
});

test('an offline voice edit merges with a newer remote voice and unrelated preferences', async () => {
  const f = fixture();
  const options = { accountId: 'student', storage: f.storage, api: f.api };
  const offline = createAccountSettings({ ...options, api: { ...f.api, read: async () => { throw Error('offline'); } } });
  offline.update({ ...settings(), readingVoice: 'quartz', readingSpeed: 'off' });
  await offline.sync();
  assert.equal(offline.getSnapshot().syncFailed, true);
  offline.dispose();
  const remote: AppSettings = { ...settings({ theme: 'dark' }), tutorVoice: 'noeul', situationVoice: 'sillage' };
  f.setRemote(envelope(remote, 5));
  const connected = createAccountSettings(options);
  await connected.sync();
  assert.deepEqual(f.remote(), { settings: { ...remote, readingVoice: 'quartz', readingSpeed: 'off' }, revision: 6 });
  connected.dispose();
});

test('a concurrent switch to English keeps its compatible lesson when the local pending choice is French only', async () => {
  const french = settings({ learningLanguage: 'fr' });
  const f = fixture(envelope(french));
  const controller = createAccountSettings({ accountId: 'student', api: f.api, storage: f.storage });
  await controller.sync();
  controller.update({ ...french, preferredMode: 'situations' });
  f.setRemote(envelope(settings({ preferredMode: 'sentence' }), 2));
  await controller.sync();
  assert.equal(controller.getSnapshot().syncFailed, false);
  assert.equal(controller.getSnapshot().settings.learningLanguage, 'en');
  assert.equal(f.remote().settings?.preferredMode, 'sentence');
  controller.dispose();
});

test('authoritative hydration replaces fallback without writing remote preferences', async () => {
  const f = fixture(envelope(settings({ theme: 'dark', helpEnabled: true }), 4));
  f.storage.setItem(SETTINGS_KEY, JSON.stringify(settings({ theme: 'light' })));
  const controller = createAccountSettings({ accountId: 'first', api: f.api, storage: f.storage });
  assert.equal(controller.getSnapshot().settings.theme, 'light');
  await controller.sync();
  assert.equal(controller.getSnapshot().settings.theme, 'dark'); assert.equal(f.writes.length, 0);
  assert.equal(JSON.parse(f.storage.getItem(accountSettingsKey('first'))!).settings.helpEnabled, true);
  const second = createAccountSettings({ accountId: 'second', api: f.api, storage: f.storage });
  assert.deepEqual(second.getSnapshot().settings, DEFAULT_SETTINGS, 'legacy values cannot leak into the next account');
  controller.dispose(); second.dispose();
});

test('a confirmed missing remote record receives the first account legacy preferences', async () => {
  const f = fixture(envelope(null)); f.storage.setItem(SETTINGS_KEY, JSON.stringify(settings({ theme: 'dark' })));
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  await controller.sync(); assert.equal(controller.getSnapshot().settings.theme, 'dark'); assert.equal(f.writes.length, 1);
  assert.equal(f.writes[0]!.expectedRevision, 0); assert.equal(f.remote().settings?.theme, 'dark');
  controller.dispose();
});

test('edits during initial hydration merge only changed leaves including independent difficulty values', async () => {
  const f = fixture(envelope(settings({ theme: 'dark', helpEnabled: true, difficulty: { grammar: 2, vocabulary: 3 } }), 7));
  const reading = deferred<AccountSettingsEnvelope>(); f.api.read = async () => reading.promise;
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  const syncing = controller.sync(); await tick();
  controller.update(settings({ difficulty: { grammar: 3, vocabulary: 1 } }));
  reading.resolve(f.remote()); await syncing;
  assert.equal(f.writes.length, 1);
  assert.deepEqual(f.writes[0]!.settings, settings({ theme: 'dark', helpEnabled: true, difficulty: { grammar: 3, vocabulary: 3 } }));
  assert.equal(f.writes[0]!.expectedRevision, 7); controller.dispose();
});

test('edits arriving during a write stay visible and are serialized after its acknowledgement', async () => {
  const f = fixture(envelope(settings())); const first = deferred<AccountSettingsEnvelope>();
  const writes: { settings: LearnerSettings; expectedRevision: number }[] = [];
  f.api.update = async input => { writes.push(input); return writes.length === 1 ? first.promise : envelope(input.settings, input.expectedRevision + 1); };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  controller.update(settings({ theme: 'dark' })); await tick();
  controller.update(settings({ theme: 'light', difficulty: { grammar: 1, vocabulary: 3 } }));
  assert.equal(writes.length, 1); assert.equal(controller.getSnapshot().settings.theme, 'light');
  first.resolve(envelope(writes[0]!.settings, 2)); await controller.sync();
  assert.equal(writes.length, 2); assert.equal(writes[1]!.expectedRevision, 2);
  assert.equal(writes[1]!.settings.theme, 'light'); assert.equal(writes[1]!.settings.difficulty.vocabulary, 3);
  assert.equal(controller.getSnapshot().settings.theme, 'light');
  assert.deepEqual(JSON.parse(f.storage.getItem(accountSettingsKey('account'))!).dirty, []); controller.dispose();
});

test('a compare-and-swap conflict refreshes siblings while retaining only locally edited leaves', async () => {
  const f = fixture(envelope(settings(), 2)); const update = f.api.update; let attempted = 0;
  f.api.update = async (input, signal) => {
    if (++attempted === 1) { f.setRemote(envelope(settings({ helpEnabled: true, difficulty: { grammar: 2, vocabulary: 3 } }), 3)); throw { status: 409 }; }
    return update(input, signal);
  };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  controller.update(settings({ theme: 'dark' })); await controller.sync();
  assert.equal(attempted, 2); assert.equal(f.reads.length, 2);
  assert.deepEqual(f.remote().settings, settings({ theme: 'dark', helpEnabled: true, difficulty: { grammar: 2, vocabulary: 3 } }));
  controller.dispose();
});

test('conflict retries are bounded and pending preferences remain cached for a later retry', async () => {
  const f = fixture(); let attempts = 0;
  f.api.update = async () => { attempts++; throw { status: 409 }; };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  controller.update(settings({ helpEnabled: true })); await controller.sync();
  assert.equal(attempts, 3); assert.equal(f.reads.length, 3);
  assert.deepEqual(JSON.parse(f.storage.getItem(accountSettingsKey('account'))!).dirty, ['helpEnabled']);
  assert.match(controller.getSnapshot().notice, /sync when you reconnect/); controller.dispose();
});

test('offline pending edits survive controller replacement and merge with newer server preferences', async () => {
  const f = fixture(); const read = f.api.read; f.api.read = async () => { throw new Error('Offline'); };
  const first = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  first.update(settings({ theme: 'dark' })); await first.sync(); first.dispose();
  f.api.read = read; f.setRemote(envelope(settings({ helpEnabled: true, difficulty: { grammar: 3, vocabulary: 2 } }), 5));
  const second = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  assert.equal(second.getSnapshot().settings.theme, 'dark'); await second.sync();
  assert.deepEqual(f.remote().settings, settings({ theme: 'dark', helpEnabled: true, difficulty: { grammar: 3, vocabulary: 2 } }));
  assert.deepEqual(JSON.parse(f.storage.getItem(accountSettingsKey('account'))!).dirty, []); second.dispose();
});

test('a failed update retains pending work and an explicit sync retries without rejecting callers', async () => {
  const f = fixture(); const update = f.api.update; let offline = true;
  f.api.update = async (input, signal) => { if (offline) throw new Error('Private transport failure'); return update(input, signal); };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  controller.update(settings({ theme: 'dark' })); await assert.doesNotReject(controller.sync());
  assert.doesNotMatch(controller.getSnapshot().notice, /Private/);
  assert.equal(controller.getSnapshot().syncFailed, true);
  offline = false; await controller.sync(); assert.equal(f.remote().settings?.theme, 'dark');
  assert.equal(controller.getSnapshot().syncFailed, false); controller.dispose();
});

test('account cache lookup rejects foreign identities and malformed leaf journals', () => {
  const f = fixture();
  for (const cache of [
    { version: 1, accountId: 'other', settings: settings({ theme: 'dark' }), dirty: ['theme'] },
    { version: 1, accountId: 'account', settings: settings({ theme: 'dark' }), dirty: ['token'] },
    { version: 1, accountId: 'account', settings: { ...settings(), theme: 'invalid' }, dirty: [] },
  ]) {
    f.storage.setItem(accountSettingsKey('account'), JSON.stringify(cache));
    const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
    assert.deepEqual(controller.getSnapshot().settings, DEFAULT_SETTINGS); controller.dispose();
  }
});

test('StrictMode-style disposal and recreation cannot let an old hydration overwrite the replacement', async () => {
  const f = fixture(); const firstRead = deferred<AccountSettingsEnvelope>(); let reads = 0; let oldSignal!: AbortSignal;
  f.api.read = async signal => { if (++reads === 1) { oldSignal = signal; return firstRead.promise; } return envelope(settings({ theme: 'light' }), 4); };
  const first = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  let oldNotifications = 0; first.subscribe(() => oldNotifications++);
  const firstSync = first.sync(); await tick(); first.dispose(); assert.equal(oldSignal.aborted, true);
  const second = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage }); await second.sync();
  const saved = f.storage.getItem(accountSettingsKey('account'));
  firstRead.resolve(envelope(settings({ theme: 'dark' }), 1)); await firstSync;
  assert.equal(oldNotifications, 0); assert.equal(f.storage.getItem(accountSettingsKey('account')), saved);
  assert.equal(second.getSnapshot().settings.theme, 'light'); second.dispose();
});

test('disposing an in-flight write preserves its pending cache and fences the late acknowledgement', async () => {
  const f = fixture(); const writing = deferred<AccountSettingsEnvelope>(); let signal!: AbortSignal;
  f.api.update = async (_input, requestSignal) => { signal = requestSignal; return writing.promise; };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  controller.update(settings({ theme: 'dark' })); const syncing = controller.sync(); await tick();
  controller.dispose(); const saved = f.storage.getItem(accountSettingsKey('account'));
  writing.resolve(envelope(settings({ theme: 'dark' }), 1)); await syncing;
  assert.equal(signal.aborted, true); assert.equal(f.storage.getItem(accountSettingsKey('account')), saved);
  assert.deepEqual(JSON.parse(saved!).dirty, ['theme']);
});

test('storage failures retain in-memory changes without claiming durable device persistence', async () => {
  const f = fixture(); f.api.read = async () => { throw new Error('Offline'); };
  const storage: StoragePort = { getItem() { throw new Error('Storage blocked'); }, setItem() { throw new Error('Storage full'); }, removeItem() {} };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage });
  controller.update(settings({ theme: 'dark' })); await controller.sync();
  assert.equal(controller.getSnapshot().settings.theme, 'dark'); assert.match(controller.getSnapshot().notice, /for this visit/);
  assert.doesNotMatch(controller.getSnapshot().notice, /saved on this device/); controller.dispose();
});

test('a concurrent first-record creation wins seeded fields that were not locally edited', async () => {
  const f = fixture(envelope(null)); let attempts = 0;
  f.storage.setItem(SETTINGS_KEY, JSON.stringify(settings({ theme: 'dark', helpEnabled: true })));
  f.api.update = async () => {
    attempts++; f.setRemote(envelope(settings({ theme: 'light', difficulty: { grammar: 3, vocabulary: 2 } }), 1));
    throw { status: 409 };
  };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  await controller.sync(); assert.equal(attempts, 1);
  assert.deepEqual(controller.getSnapshot().settings, f.remote().settings);
  assert.deepEqual(JSON.parse(f.storage.getItem(accountSettingsKey('account'))!).dirty, []); controller.dispose();
});

test('malformed remote revision pairs never hydrate or seed account preferences', async () => {
  for (const response of [envelope(null, 1), envelope(settings({ theme: 'dark' }), 0)]) {
    const f = fixture(response); const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
    await controller.sync(); assert.equal(f.writes.length, 0); assert.deepEqual(controller.getSnapshot().settings, DEFAULT_SETTINGS);
    assert.match(controller.getSnapshot().notice, /could not be synced/); controller.dispose();
  }
});

test('a failed initial read never seeds legacy preferences into an unknown remote record', async () => {
  const f = fixture(envelope(null)); f.storage.setItem(SETTINGS_KEY, JSON.stringify(settings({ theme: 'dark' })));
  f.api.read = async () => { throw new Error('Offline'); };
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  await controller.sync(); assert.equal(f.writes.length, 0); assert.equal(controller.getSnapshot().settings.theme, 'dark');
  controller.dispose();
});

test('device preferences normalize legacy icons and round-trip each supported app icon', () => {
  const storage = new MemoryStorage();
  const { appIcon, ...legacy } = settings({ learningLanguage: 'fr', theme: 'dark' });
  assert.equal(appIcon, 'duo');
  assert.deepEqual(parseSettings(legacy), { ...legacy, appIcon: 'duo' });
  for (const icon of ['duo', 'pipo', 'orbita', 'lucero', 'librito', 'eco', 'brote', 'comillas', 'michi', 'vuelo'] as const) {
    const value = settings({ appIcon: icon });
    assert.equal(saveSettings(value, storage), true);
    assert.deepEqual(loadSettings(storage), value);
  }
  for (const invalid of ['unknown', 'https://example.invalid/icon.svg', ['duo'], null]) {
    assert.equal(parseSettings({ ...legacy, appIcon: invalid }), null);
  }
});

test('an offline icon edit stays account-scoped, survives a theme conflict and can be reset to duo', async () => {
  const f = fixture(envelope(settings({ appIcon: 'pipo' }), 2));
  const options = { accountId: 'first', api: f.api, storage: f.storage };
  const cached = () => JSON.parse(f.storage.getItem(accountSettingsKey('first'))!);
  const first = createAccountSettings(options);
  await first.sync();
  assert.equal(first.getSnapshot().settings.appIcon, 'pipo');
  const { read, update } = f.api;
  f.api.read = async () => { throw new Error('Offline'); };
  first.update(settings({ appIcon: 'michi' }));
  await first.sync(); first.dispose();
  assert.deepEqual(cached().dirty, ['appIcon']);
  assert.equal(f.writes.length, 0);
  const other = createAccountSettings({ ...options, accountId: 'other' });
  assert.equal(other.getSnapshot().settings.appIcon, 'duo');
  other.dispose();

  f.api.read = read;
  const attempts: number[] = [];
  f.api.update = async (input, signal) => {
    attempts.push(input.expectedRevision);
    if (attempts.length === 1) {
      f.setRemote(envelope(settings({ appIcon: 'pipo', theme: 'dark' }), 3));
      throw { status: 409 };
    }
    return update(input, signal);
  };
  const restored = createAccountSettings(options);
  assert.equal(restored.getSnapshot().settings.appIcon, 'michi');
  await restored.sync();
  assert.deepEqual(attempts, [2, 3]);
  assert.deepEqual(f.remote(), envelope(settings({ appIcon: 'michi', theme: 'dark' }), 4));
  assert.deepEqual(cached().dirty, []);
  restored.update({ ...restored.getSnapshot().settings, appIcon: 'duo' });
  await restored.sync(); restored.dispose();
  assert.deepEqual(f.remote(), envelope(settings({ appIcon: 'duo', theme: 'dark' }), 5));
  assert.equal(cached().settings.appIcon, 'duo');
  assert.deepEqual(cached().dirty, []);
});

test('a pending theme in a legacy cache leaves the remote app icon intact', async () => {
  const f = fixture(envelope(settings({ appIcon: 'brote' }), 5));
  const { appIcon: _icon, ...legacy } = settings({ theme: 'dark' });
  f.storage.setItem(accountSettingsKey('account'), JSON.stringify({
    version: 1, accountId: 'account', settings: legacy, dirty: ['theme'],
  }));
  const controller = createAccountSettings({ accountId: 'account', api: f.api, storage: f.storage });
  assert.deepEqual(controller.getSnapshot().settings, settings({ theme: 'dark', appIcon: 'duo' }));
  await controller.sync();
  assert.deepEqual(f.remote(), envelope(settings({ theme: 'dark', appIcon: 'brote' }), 6));
  controller.dispose();
});

test('legacy browser settings start silent and invalid sound fields cannot opt a learner in', () => {
  const legacy = {
    schemaVersion: 1, theme: 'dark', helpEnabled: true, untimedHelp: false,
    difficulty: { grammar: 1, vocabulary: 1 }, preferredMode: 'verb-image', sentenceTense: 'all',
  };
  assert.deepEqual(parseSettings(legacy), {
    ...legacy, learningLanguage: 'en', appIcon: 'duo', soundEnabled: false, soundPack: 'bubble',
    soundVolume: 60, navigationSounds: true, notificationSounds: true,
  });
  for (const invalid of [
    { soundEnabled: 'true' }, { soundPack: '../other' }, { soundPack: null }, { soundVolume: null },
    { soundVolume: NaN }, { soundVolume: 0.5 }, { navigationSounds: 1 }, { notificationSounds: null },
  ]) {
    assert.equal(parseSettings({ ...legacy, soundEnabled: true, ...invalid }), null);
  }
  const storage = new MemoryStorage();
  const muted = settings({ soundEnabled: true, soundVolume: 0, soundPack: 'paper', navigationSounds: false });
  assert.equal(saveSettings(muted, storage), true);
  assert.deepEqual(loadSettings(storage), muted);
});

test('offline sound edits survive reload and merge with independent sound changes after a revision conflict', async () => {
  const f = fixture(envelope(settings(), 2));
  const options = { accountId: 'student', api: f.api, storage: f.storage };
  const { read, update } = f.api;
  f.api.read = async () => { throw new Error('Offline'); };
  const offline = createAccountSettings(options);
  const local = settings({ soundPack: 'pixel', soundVolume: 0, notificationSounds: false });
  offline.update(local);
  await offline.sync();
  assert.equal(offline.getSnapshot().syncFailed, true);
  offline.dispose();

  f.api.read = read;
  const attempts: number[] = [];
  f.api.update = async (input, signal) => {
    attempts.push(input.expectedRevision);
    if (attempts.length === 1) {
      f.setRemote(envelope(settings({ soundEnabled: true, navigationSounds: false, soundVolume: 85, theme: 'dark' }), 3));
      throw { status: 409 };
    }
    return update(input, signal);
  };
  const restored = createAccountSettings(options);
  assert.deepEqual(restored.getSnapshot().settings, local);
  await restored.sync();
  const merged = settings({ ...local, soundEnabled: true, navigationSounds: false, theme: 'dark' });
  assert.deepEqual(attempts, [2, 3]);
  assert.deepEqual(f.remote(), envelope(merged, 4));
  assert.deepEqual(restored.getSnapshot().settings, merged);
  assert.deepEqual(JSON.parse(f.storage.getItem(accountSettingsKey('student'))!).dirty, []);
  restored.update(settings({ theme: 'dark' }));
  await restored.sync();
  assert.deepEqual(f.remote(), envelope(settings({ theme: 'dark' }), 5));
  restored.dispose();
});
