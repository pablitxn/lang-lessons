import type { LearningLanguage } from '../contracts';
import { LIVE_MODEL, type TutorVoice } from '../foundation/live-model';
import { readingId } from '../foundation/reading-lines';

const rate = 24000;
const leadIn = 0.06;
type Script =
  | { sessionId: string; lineId: string; voice?: TutorVoice }
  | { language: LearningLanguage; text: string; voice: TutorVoice; speed: 'normal' | 'slow' };

/** A single completed course clip can be replayed in memory. Never retain partial or learner audio. */
export function createLessonAudio() {
  let last: { key: string; samples: Uint8Array } | undefined;
  let generation = 0;
  function clear() { generation++; last = undefined; }

  async function play(script: Script, cancel: AbortSignal, started: () => void) {
    cancel.throwIfAborted();
    const key = JSON.stringify(script);
    if (last?.key !== key) clear();
    const replay = last?.samples;
    const revision = ++generation;
    const duration = 'text' in script && script.text.length > 150 ? 32 : 20;
    const lifetime = new AbortController();
    const signal = AbortSignal.any([cancel, lifetime.signal, AbortSignal.timeout((duration + 10) * 1000)]);
    const context = new AudioContext({ latencyHint: 'interactive' });
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const stopped = new Promise<void>(resolve => signal.addEventListener('abort', () => {
      if (context.state !== 'closed') void context.close().catch(() => {});
      resolve();
    }, { once: true }));

    async function stream() {
      const reading = 'text' in script;
      const body = reading
        ? { lineId: await readingId(script.language, script.text), voice: script.voice, speed: script.speed }
        : script;
      signal.throwIfAborted();
      const response = await fetch(reading ? '/api/realtime/read-aloud' : '/api/realtime/situation-speech', {
        method: 'POST', credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (!response.ok || response.headers.get('X-Voice-Model') !== LIVE_MODEL
        || script.voice && response.headers.get('X-Voice-Name') !== script.voice
        || response.headers.get('Content-Type') !== 'audio/pcm;rate=24000' || !response.body) {
        await response.body?.cancel();
        throw new Error('Live speech unavailable.');
      }
      reader = response.body.getReader();
    }

    try {
      // Resume within the gesture while the broker connects. Keep a single audio clock.
      await Promise.race([stopped, Promise.all([
        context.state === 'running' ? undefined : context.resume(), replay ? undefined : stream(),
      ])]);
      signal.throwIfAborted();
      let next = 0, bytes = 0;
      let remaining: number | undefined;
      let finished: Promise<void> | undefined;
      const chunks: Uint8Array[] = [];
      function schedule(data: Uint8Array) {
        // HTTP boundaries may split a little-endian sample.
        const chunk = remaining === undefined ? data : new Uint8Array(data.length + 1);
        if (remaining !== undefined) { chunk[0] = remaining; chunk.set(data, 1); }
        remaining = chunk.length % 2 ? chunk.at(-1) : undefined;
        const length = Math.floor(chunk.length / 2);
        if (!length) return;
        const buffer = context.createBuffer(1, length, rate);
        const samples = buffer.getChannelData(0);
        const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.length);
        for (let i = 0; i < length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        const first = !finished;
        finished = new Promise(resolve => { source.onended = () => { source.disconnect(); resolve(); }; });
        if (next <= context.currentTime) next = context.currentTime + (replay ? 0 : leadIn);
        source.start(next);
        next += buffer.duration;
        if (first) started();
      }

      if (replay) schedule(replay);
      while (reader) {
        const part = await reader.read();
        signal.throwIfAborted();
        if (part.done) break;
        bytes += part.value.length;
        if (bytes > duration * rate * 2) throw new Error('Oversized audio stream.');
        if (part.value.length) {
          chunks.push(part.value);
          schedule(part.value);
        }
      }
      if (!finished || remaining !== undefined) throw new Error('Incomplete audio stream.');
      await Promise.race([finished, stopped]);
      signal.throwIfAborted();
      if (!replay && revision === generation) {
        const samples = new Uint8Array(bytes);
        let offset = 0;
        for (const chunk of chunks) { samples.set(chunk, offset); offset += chunk.length; }
        last = { key, samples };
      }
    } finally {
      lifetime.abort();
      void reader?.cancel().catch(() => {});
    }
  }

  return { play, clear };
}
