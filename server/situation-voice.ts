import WebSocket from 'ws';
import type { SituationLine } from '../src/content/situation-lines';
import { LIVE_MODEL } from '../src/foundation/live-model';

const roles = {
  gare: ['brise', 'a ticket agent at a French train station'],
  hotel: ['brise', 'a helpful hotel receptionist'],
  cafe: ['brise', 'a friend arranging a coffee date'],
  boulangerie: ['sillage', 'a baker serving a customer'],
  telephone: ['sillage', 'a hairdresser taking a call'],
} as const;

// Give Live the spoken form of the numbers printed in this curriculum.
const numbers: Record<string, string> = {
  '4,80': 'quatre euros quatre-vingts', 6: 'six', 14: 'quatorze', 15: 'quinze', 16: 'seize',
  17: 'dix-sept', 18: 'dix-huit', 30: 'trente', 42: 'quarante-deux', 45: 'quarante-cinq',
  48: 'quarante-huit', 50: 'cinquante', 204: 'deux cent quatre', 312: 'trois cent douze',
};
export function spokenFrench(text: string) {
  return text.replace(/4,80\s*€/g, numbers['4,80']!)
    .replace(/(\d+)\s*h\s*(\d+)?/g, (_, hour, minute) => hour + ' heures ' + (minute ?? ''))
    .replace(/€/g, ' euros').replace(/\d+/g, n => numbers[n] ?? n).replace(/\s+/g, ' ').trim();
}

export function situationSession(line: SituationLine) {
  const [voice, role] = roles[line.scene];
  return {
    model: LIVE_MODEL, store: false, delegation: { type: 'client' },
    audio: { format: { type: 'audio/pcm', rate: 24000 }, output: { voice } },
    instructions: `You are ${role}. Speak natural French from France at a clear, relaxed conversational pace. Say the supplied line exactly once. Then stay silent. Do not delegate.`,
    input: [{ type: 'message', role: 'developer', content: [{ type: 'input_text',
      text: 'Begin immediately in French. Say exactly the following line once, then listen silently: ' + spokenFrench(line.text) }] }],
  };
}

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const normalize = (text: string) => spokenFrench(text).normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const silence = Buffer.alloc(1920).toString('base64'); // 40 ms of mono PCM16 at 24 kHz.
type Connect = (url: string, options: WebSocket.ClientOptions) => Pick<WebSocket, 'on' | 'send' | 'terminate' | 'readyState' | 'bufferedAmount'>;

export interface SituationSpeech {
  apiKey: string;
  line: SituationLine;
  signal: AbortSignal;
  write(audio: Buffer): void;
}

/** One bounded, listen-only Live session. No microphone, storage, retries or assessment. */
export function streamSituationSpeech({ apiKey, line, signal, write }: SituationSpeech,
  connect: Connect = (url, options) => new WebSocket(url, options)) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const session = situationSession(line);
    const expected = normalize(line.text);
    const socket = connect('wss://api.openai.com/v1/live/sessions', {
      headers: { Authorization: 'Bearer ' + apiKey }, handshakeTimeout: 8000, maxPayload: 131072,
      perMessageDeflate: false, followRedirects: false,
    });
    let started = false, closing = false, complete = false;
    let transcript = '', received = 0, lastEnd = -1, quiet = 0;
    let voiced = false, matched = false;
    let input: NodeJS.Timeout | undefined;
    let drain: NodeJS.Timeout | undefined;
    const pending: Buffer[] = [];
    const timeout = setTimeout(fail, 22000).unref();
    function finish(success: boolean) {
      if (closing) return;
      closing = true;
      signal.removeEventListener('abort', fail);
      clearTimeout(timeout);
      clearInterval(input);
      if (started && socket.readyState === WebSocket.OPEN) {
        drain = setTimeout(() => socket.terminate(), 2000).unref();
        try { socket.send(JSON.stringify({ type: 'session.close' })); } catch { socket.terminate(); }
      } else socket.terminate();
      if (success) resolve();
      else reject(new Error('Live speech unavailable.'));
    }
    function fail() { finish(false); }
    function send(data: object) {
      if (closing) return;
      if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 65536) return fail();
      try { socket.send(JSON.stringify(data)); } catch { fail(); }
    }
    signal.addEventListener('abort', fail, { once: true });
    socket.on('error', fail);
    socket.on('close', () => { clearTimeout(drain); fail(); });
    socket.on('open', () => send({ type: 'session.start', event_id: 'start', session }));
    socket.on('message', raw => {
      try {
        if (!Buffer.isBuffer(raw) || raw.length > 131072) return fail();
        const event: unknown = JSON.parse(raw.toString('utf8'));
        if (!object(event) || typeof event.type !== 'string') return fail();
        if (event.type === 'session.closed') {
          clearTimeout(drain);
          socket.terminate();
          return fail();
        }
        if (closing) return;
        if (event.type === 'error') return fail();
        if (event.type === 'session.started') {
          const info = event.session;
          if (started || !object(info) || typeof info.id !== 'string' || !/^live_[\w-]{1,195}$/.test(info.id)
            || info.model !== LIVE_MODEL || !object(info.audio)
            || !object(info.audio.output) || info.audio.output.voice !== session.audio.output.voice
            || !object(info.audio.format) || info.audio.format.type !== 'audio/pcm' || info.audio.format.rate !== 24000) return fail();
          started = true;
          input = setInterval(() => send({ type: 'session.input_audio.append', audio: silence }), 40);
          return;
        }
        if (!started) return fail();
        if (event.type === 'session.output_transcript.delta') {
          if (typeof event.delta !== 'string' || transcript.length + event.delta.length > 600
            || typeof event.start_ms !== 'number' || !Number.isFinite(event.start_ms) || event.start_ms < 0
            || typeof event.end_ms !== 'number' || !Number.isFinite(event.end_ms)
            || event.end_ms < event.start_ms || event.end_ms <= lastEnd) return fail();
          lastEnd = event.end_ms;
          transcript += event.delta;
          const prefix = normalize(transcript);
          if (!expected.startsWith(prefix)) return fail();
          if (prefix && !matched) {
            matched = true;
            for (const chunk of pending) write(chunk);
            pending.length = 0;
          }
          complete = prefix === expected;
          return;
        }
        if (event.type !== 'session.output_audio.delta') return;
        if (typeof event.delta !== 'string' || !event.delta || event.delta.length > 64000
          || event.delta.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(event.delta)) return fail();
        const chunk = Buffer.from(event.delta, 'base64');
        received += chunk.length;
        if (!chunk.length || chunk.length % 2 || received > 20 * 48000) return fail();
        // Live emits continuous PCM, including silence. Preserve a little lead-in
        // and stop only after both the final words and a quiet audio tail.
        let audible = false;
        for (let i = 0; i < chunk.length; i += 2) {
          if (Math.abs(chunk.readInt16LE(i)) > 240) { audible = true; break; }
        }
        voiced ||= audible;
        quiet = audible ? 0 : quiet + chunk.length;
        if (!matched) {
          if (!voiced) pending.length = 0;
          pending.push(chunk);
          if (received > 5 * 48000) return fail();
        } else write(chunk);
        if (complete && voiced && quiet >= 0.45 * 48000) finish(true);
      } catch { fail(); }
    });
  });
}
