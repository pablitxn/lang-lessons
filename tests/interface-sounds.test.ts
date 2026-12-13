import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DEFAULT_SETTINGS, SOUND_PACKS } from '../src/contracts';
import { createInterfaceSounds, soundUrl, type SoundCue } from '../src/platform/interface-sounds';

const cues: SoundCue[] = ['navigate', 'back', 'select', 'notification', 'success'];
const enabled = { ...DEFAULT_SETTINGS, soundEnabled: true };

test('each collection has five distinct, short, local PCM effects', async () => {
  const clips = await Promise.all(SOUND_PACKS.flatMap(pack => cues.map(async cue => {
    const url = soundUrl(pack, cue);
    const wav = await readFile(new URL('../public' + url, import.meta.url));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF', url);
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE', url);
    assert.equal(wav.readUInt16LE(20), 1, url);
    assert.equal(wav.readUInt16LE(22), 1, url);
    assert.equal(wav.readUInt32LE(24), 24000, url);
    assert.equal(wav.readUInt16LE(34), 16, url);
    assert.ok(wav.length > 1000 && wav.length < 24000, url);
    return wav.subarray(44).toString('base64');
  })));
  assert.equal(new Set(clips).size, 50);
});

// Simulate only the browser audio boundary. The smoke suite exercises Chromium's real decoder.
function environment(t: test.TestContext) {
  const page = Object.assign(new EventTarget(), { hidden: false });
  const requests: string[] = [];
  let starts = 0;
  let stops = 0;
  let closed = 0;
  const gain = { value: 0 };
  class Audio {
    state = 'running';
    async close() { closed++; }
    async decodeAudioData() { return {}; }
    createGain() { return { gain, connect() {} }; }
    createBufferSource() {
      return { connect: (node: unknown) => node, start() { starts++; }, stop() { stops++; } };
    }
  }
  const browser = { AudioContext: Audio, document: page, window: new EventTarget() };
  Object.assign(globalThis, browser);
  const sounds = createInterfaceSounds();
  const dispose = sounds.mount();
  t.after(() => {
    dispose();
    for (const name of Object.keys(browser)) Reflect.deleteProperty(globalThis, name);
  });
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url);
    return new Response('fixture');
  });
  return { sounds, dispose, page, requests, fetch, gain, counts: () => ({ starts, stops, closed }) };
}

test('the newest cue wins, cached audio follows volume, and overlapping microphone holds prevent replay', async t => {
  const { sounds, counts, requests, gain } = environment(t);
  await sounds.play('navigate');
  sounds.configure({ ...enabled, soundVolume: 0 });
  await sounds.play('success');
  assert.equal(requests.length, 0);
  sounds.configure(enabled);
  assert.equal(requests.length, 5);
  assert.ok(requests.every(path => path.startsWith('/sounds/custom/bubble/')));
  assert.equal(counts().starts, 0, 'Preloading a selected pack never starts playback');
  await Promise.all([sounds.play('navigate'), sounds.play('navigate')]);
  assert.equal(requests.length, 5);
  assert.equal(counts().starts, 1);
  const releaseCall = sounds.pause();
  const releaseMic = sounds.pause();
  releaseCall();
  await sounds.play('notification');
  assert.equal(counts().starts, 1);
  releaseMic();
  sounds.configure({ ...enabled, soundVolume: 35 });
  await sounds.play('navigate');
  assert.equal(gain.value, .35);
  assert.equal(requests.length, 5);
  sounds.configure(DEFAULT_SETTINGS);
  assert.deepEqual(counts(), { starts: 2, stops: 2, closed: 1 });
});

test('late downloads stay silent across a call, mute, tab suspension or account exit', async t => {
  const { sounds, counts, page, dispose } = environment(t);
  sounds.configure(enabled);
  const pending = sounds.play('notification');
  sounds.pause()();
  await pending;
  const muted = sounds.play('navigate');
  sounds.configure({ ...enabled, navigationSounds: false });
  await muted;
  const hidden = sounds.play('success');
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  page.hidden = false;
  await hidden;
  const closing = sounds.play('success');
  dispose();
  await closing;
  assert.equal(counts().starts, 0);
});

test('a failed sound is evicted and the next gesture can retry it', async t => {
  const { sounds, fetch, counts } = environment(t);
  fetch.mock.mockImplementationOnce(async () => new Response('', { status: 503 }));
  sounds.configure(enabled);
  assert.equal(await sounds.play('navigate'), false);
  assert.equal(await sounds.play('navigate'), true);
  assert.equal(counts().starts, 1);
});

test('a slow preview may finish while the panel is open, but stale previews and navigation stay silent', async t => {
  const { sounds, counts } = environment(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  sounds.configure(enabled);
  const navigation = sounds.play('back');
  now += 2400;
  assert.equal(await navigation, false);
  const preview = sounds.play('back', enabled);
  now += 2400;
  assert.equal(await preview, true);
  const leaving = sounds.play('select', enabled);
  sounds.stopPreview();
  await leaving;
  assert.equal(counts().starts, 1);
});
