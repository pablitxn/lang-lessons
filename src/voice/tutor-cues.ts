import { TRANSLATION_HINTS } from '../assessment/coaching-policy';

/** Fixed application speech only. No learner audio, transcripts or provider responses are cached here. */
export const tutorLines = {
  'explain-translation': '¡Bien! ¿Qué tiempo usaste, cómo lo formaste y por qué?',
  'explain-translation-alt': '¡Muy bien! ¿Cómo armaste la frase y por qué elegiste ese tiempo?',
  'explanation-complete': '¡Muy bien! Completaste la explicación. Cuando quieras, pasá a la siguiente frase.',
  'hint-message': TRANSLATION_HINTS[0],
  'hint-context': TRANSLATION_HINTS[1],
  'hint-detail': TRANSLATION_HINTS[2],
  'verb-sentence': '¡Bien! Ahora probá con una frase corta.',
  'verb-first-form': 'Vamos de a una. Probá con la primera forma.',
  clarify: '¿Podés repetirlo un poquito más claro?',
} as const;
type Cue = keyof typeof tutorLines;
const digests: Record<Cue, string> = {
  'explain-translation': 'Rjbf/4gc4MTG1PDFzPCvMcTA+Poe9qEcGLN1WKuk/Ak=',
  'hint-message': 'vyTHkdewcl/LpQ6J4ebwz3qD/5MyspSJFDf96xlWHP0=',
  'hint-context': 'dWNMDT6mfGIAScUk120AgDE0PSh8Pi70sfvsSk9bcrg=',
  'hint-detail': 'Vu+Y3KA45eJOkcovwAVm9h4sG3AQ6QkNGZw8eDeTZJM=',
  'explanation-complete': 'kOCULfBPuyqmbln7lyi5kTKZaW5oEa3+hX53wHsW7SE=',
  'verb-sentence': 'abuL2iFZmUPSpIm3OdICeiBxRfD3yfphisFfp6nlFco=',
  'verb-first-form': 'kxnYG2iefj+YtTYPiOylLN2FgIxnh6p3w3pZMKMI62E=',
  'explain-translation-alt': 'BmPg+6E2H/jPDZbM25D14FSYbPRlJeOtgONaGGmK0rE=',
  'clarify': 'rqY6hw5RZ3yZqEx4+LuQjBBV32FWolKoBcG2XiURClY=',
};
const byText = new Map<string, Cue>(Object.entries(tutorLines).map(([id, text]) => [text, id as Cue]));
export interface TutorCues {
  play(text: string, signal: AbortSignal, ended: () => void): Promise<number> | undefined;
  hold?(track: MediaStreamTrack): HeldSpeech | undefined;
  dispose(): void;
}
export interface HeldSpeech {
  delayMs: number;
  release(): boolean;
  discard(): void;
}

/** Reuse the call's running player only when Live is a syllable early.
 * The delay node retains a bounded window in memory. A missed deadline
 * discards the entire line rather than starting in the middle of a word. */
export function holdSpeech(audio: AudioContext, track: MediaStreamTrack): HeldSpeech {
  const source = audio.createMediaStreamSource(new MediaStream([track]));
  const delay = audio.createDelay(0.6);
  const gate = audio.createGain();
  delay.delayTime.value = 0.6;
  gate.gain.value = 0;
  const deadline = audio.currentTime + 0.55;
  source.connect(delay);
  delay.connect(gate);
  gate.connect(audio.destination);
  let closed = false;
  return {
    delayMs: 600,
    release() {
      if (closed || audio.state !== 'running' || audio.currentTime >= deadline) return false;
      gate.gain.value = 1;
      return true;
    },
    discard() {
      closed = true;
      gate.disconnect();
      delay.disconnect();
      source.disconnect();
    },
  };
}

function saveData() {
  if (typeof navigator === 'undefined' || !('connection' in navigator)) return false;
  const link = navigator.connection;
  return !!link && typeof link === 'object' && 'saveData' in link && link.saveData === true;
}

/** Load just the selected phrase, after validation. A cold/blocked player
 * falls back to native Live speech. The owning line limits the wait. */
export function createTutorCues(request: typeof fetch, createContext = () => new AudioContext({ latencyHint: 'interactive' })): TutorCues {
  const buffers = new Map<Cue, AudioBuffer>();
  let context: AudioContext | undefined;
  let closed = false;
  async function start(id: Cue, signal: AbortSignal, ended: () => void) {
    const audio = context ??= createContext();
    const decoded = buffers.get(id);
    async function load() {
      if (decoded) return decoded;
      const response = await request(`/tutor-cues/${id}.m4a`, {
        mode: 'same-origin', cache: 'force-cache', integrity: 'sha256-' + digests[id], signal,
      });
      if (!response.ok) throw new Error('Tutor cue unavailable.');
      const buffer = await audio.decodeAudioData(await response.arrayBuffer());
      if (buffer.duration <= 0 || buffer.duration > 12) throw new Error('Invalid tutor cue.');
      return buffer;
    }
    const [buffer] = await Promise.all([load(), audio.state === 'running' ? undefined : audio.resume()]);
    signal.throwIfAborted();
    if (closed || audio.state !== 'running') throw new Error('Tutor audio is suspended.');
    buffers.set(id, buffer);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    function stop() {
      source.onended = null;
      source.disconnect();
      source.stop();
    }
    source.onended = () => {
      signal.removeEventListener('abort', stop);
      source.disconnect();
      if (!closed && !signal.aborted) ended();
    };
    source.start();
    signal.addEventListener('abort', stop, { once: true });
    return buffer.duration;
  }
  return {
    hold(track) {
      if (!closed && context?.state === 'running') return holdSpeech(context, track);
    },
    play(text, signal, ended) {
      const id = byText.get(text);
      if (!id || closed || signal.aborted || (!buffers.has(id) && saveData())) return;
      return start(id, signal, ended);
    },
    dispose() {
      closed = true;
      buffers.clear();
      void context?.close().catch(() => {});
    },
  };
}
