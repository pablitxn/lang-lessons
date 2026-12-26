import { LIVE_MODEL } from '../../foundation/live-model';
import { situationLines } from '../../content/situation-lines';

const rate = 24000;
/** Schedule consecutive PCM chunks on one audio clock. No learner audio enters this request. */
export async function playSituationLine(sessionId: string, text: string, cancel: AbortSignal) {
  const match = [...situationLines].find(([, line]) => line.text === text);
  if (!match) throw new Error('Unknown situation line.');
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(30000)]);
  const context = new AudioContext({ latencyHint: 'interactive' });
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const abort = () => { void context.close().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  try {
    signal.throwIfAborted();
    if (context.state !== 'running') await context.resume();
    signal.throwIfAborted();
    const response = await fetch('/api/realtime/situation-speech', {
      method: 'POST', credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId, lineId: match[0] }),
    });
    if (!response.ok || response.headers.get('X-Voice-Model') !== LIVE_MODEL
      || response.headers.get('Content-Type') !== 'audio/pcm;rate=24000' || !response.body) {
      await response.body?.cancel();
      throw new Error('Live speech unavailable.');
    }
    reader = response.body.getReader();
    let remaining: number | undefined;
    let bytes = 0, next = 0;
    let finished: Promise<void> | undefined;
    while (true) {
      const part = await reader.read();
      signal.throwIfAborted();
      if (part.done) break;
      bytes += part.value.length;
      if (bytes > 20 * rate * 2) throw new Error('Oversized audio stream.');
      // HTTP boundaries may split a little-endian sample.
      const chunk = remaining === undefined ? part.value : new Uint8Array(part.value.length + 1);
      if (remaining !== undefined) { chunk[0] = remaining; chunk.set(part.value, 1); }
      remaining = chunk.length % 2 ? chunk.at(-1) : undefined;
      const length = Math.floor(chunk.length / 2);
      if (!length) continue;
      const buffer = context.createBuffer(1, length, rate);
      const samples = buffer.getChannelData(0);
      const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.length);
      for (let i = 0; i < length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      finished = new Promise(resolve => { source.onended = () => { source.disconnect(); resolve(); }; });
      if (next <= context.currentTime) next = context.currentTime + 0.18;
      source.start(next);
      next += buffer.duration;
    }
    if (!finished || remaining !== undefined) throw new Error('Incomplete audio stream.');
    await Promise.race([finished, new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))]);
    signal.throwIfAborted();
  } finally {
    signal.removeEventListener('abort', abort);
    void reader?.cancel().catch(() => {});
    if (context.state !== 'closed') abort();
  }
}
