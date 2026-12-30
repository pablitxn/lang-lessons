import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { LIVE_MODEL } from '../src/foundation/live-model';
import { readingId } from '../src/foundation/reading-lines';
import { createLessonAudio } from '../src/platform/lesson-audio';

const sample = { language: 'fr', text: 'être', voice: 'halo', speed: 'slow' } as const;

function fixture(t: TestContext) {
  const calls: { url: string; data: unknown }[] = [];
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const origin = 'https://lessons.example.invalid';
  Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL(origin) });
  t.after(() => {
    if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation);
    else Reflect.deleteProperty(globalThis, 'location');
  });
  const scheduled: { time: number; samples: number[] }[] = [];
  let chunks = [new Uint8Array([0]), new Uint8Array([128, 0, 64, 255]), new Uint8Array([255])];
  const headers = {
    'Content-Type': 'audio/pcm;rate=24000', 'X-Voice-Model': LIVE_MODEL, 'X-Voice-Name': sample.voice as string,
  };
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const target = new URL(url);
    assert.equal(target.origin, origin);
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.referrerPolicy, 'no-referrer');
    calls.push({ url: target.pathname, data: JSON.parse(String(init.body)) });
    return new Response(new ReadableStream({
      start(controller) { for (const chunk of chunks) controller.enqueue(chunk); controller.close(); },
    }), { headers });
  });

  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  class FakeContext {
    currentTime = 1;
    state = 'running';
    async close() { this.state = 'closed'; }
    createBuffer(channels: number, size: number, rate: number) {
      assert.equal(channels, 1);
      assert.equal(rate, 24000);
      const data = new Float32Array(size);
      return { duration: size / rate, getChannelData: () => data };
    }
    createBufferSource() {
      return {
        buffer: null as ReturnType<FakeContext['createBuffer']> | null,
        connect() {}, disconnect() {}, onended() {},
        start(time: number) {
          scheduled.push({ time, samples: Array.from(this.buffer!.getChannelData()) });
          queueMicrotask(() => this.onended());
        },
      };
    }
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: FakeContext });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });
  const player = createLessonAudio();
  const play = (script: Parameters<typeof player.play>[0] = sample) => player.play(script, new AbortController().signal, () => {});
  return { player, play, headers, calls, scheduled, setAudio: (bytes: number) => { chunks = [new Uint8Array(bytes)]; } };
}

test('split PCM samples keep their sign and only a finished course reading replays on the same voice and speed', async t => {
  const { player, play, calls, scheduled } = fixture(t);
  await play();
  assert.deepEqual(calls, [{ url: '/api/realtime/read-aloud', data: {
    lineId: await readingId('fr', sample.text), voice: 'halo', speed: 'slow',
  } }]);
  assert.deepEqual(scheduled.flatMap(part => part.samples), [-1, 0.5, -1 / 32768]);
  assert.equal(scheduled[1]!.time, scheduled[0]!.time + 2 / 24000);
  await play();
  assert.equal(calls.length, 1);
  assert.deepEqual(scheduled.at(-1), { time: 1, samples: [-1, 0.5, -1 / 32768] });
  await play({ ...sample, speed: 'normal' });
  assert.equal(calls.length, 2);
  player.clear();
  await play({ ...sample, speed: 'normal' });
  assert.equal(calls.length, 3);
});

test('unexpected voices, truncated audio and oversized streams never become a replay', async t => {
  const { play, headers, setAudio, calls, scheduled } = fixture(t);
  headers['X-Voice-Name'] = 'brise';
  await assert.rejects(play(), /unavailable/);
  assert.equal(scheduled.length, 0);
  headers['X-Voice-Name'] = 'halo';
  setAudio(960002);
  await assert.rejects(play(), /Oversized/);
  assert.equal(scheduled.length, 0);
  for (const length of [0, 3]) {
    setAudio(length);
    await assert.rejects(play(), /Incomplete/);
  }
  setAudio(4);
  await play();
  await play();
  assert.equal(calls.length, 5);
});

test('stopping after the first scheduled block never populates the replay for another turn or session', async t => {
  const { player, play, calls } = fixture(t);
  const cancel = new AbortController();
  const turn = { sessionId: 'one', lineId: 'gare-1', voice: 'halo' } as const;
  await assert.rejects(player.play(turn, cancel.signal, () => cancel.abort()), { name: 'AbortError' });
  await play(turn);
  await play(turn);
  await play({ ...turn, sessionId: 'two' });
  assert.equal(calls.length, 3);
  assert.equal(calls[0]!.url, '/api/realtime/situation-speech');
});
