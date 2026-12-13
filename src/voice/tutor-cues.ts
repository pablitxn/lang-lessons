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
  'auxiliary-do': 'En presente simple, el auxiliar concuerda con el sujeto y el verbo queda en su forma base.',
  'future-continuous-form': '¿Qué auxiliares usaste para formar el futuro continuo?',
  'future-going-to-form': '¿Cómo formaste el futuro con going to en tu frase?',
  'future-perfect-continuous-form': '¿Cómo formaste el futuro perfecto continuo en tu frase?',
  'future-perfect-form': '¿Qué va antes del participio en futuro perfecto?',
  'future-simple-form': '¿Cómo combinaste el auxiliar con el verbo en futuro simple?',
  'past-continuous-form': '¿Cómo combinaste el auxiliar y el verbo en pasado continuo?',
  'past-perfect-continuous-form': '¿Cómo formaste el pasado perfecto continuo en tu frase?',
  'past-perfect-form': '¿Qué auxiliar va antes del participio en pasado perfecto?',
  'present-continuous-form': '¿Qué auxiliar usaste para formar el presente continuo?',
  'present-habit': 'Una rutina que se repite se puede expresar en presente simple.',
  'present-perfect-continuous-form': '¿Qué auxiliares usaste para formar el presente perfecto continuo?',
  'present-perfect-form': '¿Cómo formaste el presente perfecto con ese participio?',
  'present-simple-form': '¿Cómo cambia el verbo con el sujeto en presente simple?',
  'present-simple-time': 'En presente simple, fijate si hablás de una rutina o de un estado.',
  'simple-past-form': '¿Cómo formaste el pasado simple con ese verbo?',
  'simple-past-time': 'El pasado simple ubica la acción en un momento que ya terminó.',
  'subject-agreement': 'Fijate cómo concuerda el verbo con el sujeto de tu frase.',
  'tense-why': '¿Qué parte de la frase te hizo elegir ese tiempo?',
  'third-person-s': 'Con él o ella, en presente simple afirmativo, el verbo lleva ese al final.',
  'verb-shape': '¿Qué le cambiaste al verbo y por qué?',
  'habit-reason': 'El presente simple encaja porque estás describiendo algo que se repite.',
  'habit-contrast': 'Una rutina actual va en presente simple. En pasado, hablarías de una rutina anterior.',
  'third-person-reason': 'La ese marca que el verbo concuerda con la tercera persona del singular.',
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
  'auxiliary-do': 'aIkF8Bvzl0stKcceELiUElDZ0yBuGGgIfP7Pne5/EOU=',
  'future-continuous-form': 'GjutXxnAH/7E3H5aBDP4WHhbhubvBc/Js/5lJj+6LWo=',
  'future-going-to-form': 'bQSvjJoNVh+oYIXGxgDGHTUuZ/92TlDM2dgd6sjuJgo=',
  'future-perfect-continuous-form': 'Vv6Sbke4m6G8Dk2M1d8c+N2tnnTEwT5o16bYb/jHvGU=',
  'future-perfect-form': '+WxUqIxRyrCV9RnVHSABsEdcKx9actylQC7cBmei50Q=',
  'future-simple-form': 'Sr1s/3h7RABF71WVDnM/ALHn025CBRT0K5gDzLuG7TM=',
  'past-continuous-form': '34O0zrPz2NnM2KMnPpLYIyRp+YfqkPtRDi+loXcp74k=',
  'past-perfect-continuous-form': 'A/1OxrBwiafiw6j3VdKI/eU3uz3gjF7n2eiiMzqdI1c=',
  'past-perfect-form': 'EhhoQCyJsK1kQtJ3ibZWRbLbWILB6+WyIzOyLlx8HAM=',
  'present-continuous-form': '36MVfGqKZOFafCkC77YwIP/qmKEHHeExy41wpc3Kht8=',
  'present-habit': 'U9SuEIEib7FQzk9vG/gGyKgEQ1ucL29nIOAiSLzltYA=',
  'present-perfect-continuous-form': '1RJvHhofV2wYGXeuGTdOw/ywXqc0+hEgxNqwPqABRo0=',
  'present-perfect-form': '6f/ARMdaCq12P2pCkY75ayJc2i2mUreYVHMANeGN6ds=',
  'present-simple-form': 'R4AnRzHo0zkRcSibdo5vmlAQOAu+5BGHYWMVJq6R1Us=',
  'present-simple-time': '3Lk/kCDnmBoWWIs0NkPI5Xu3z+SwcYLaTclCJfwixkk=',
  'simple-past-form': '8Qv6hELr6T+Lz84DypmJotz8PRJh9Ybx5nLmQe/8NUQ=',
  'simple-past-time': '7t2oyGnIoIPcz2+EYtjknXxWDTQ7y/nMnkNhjJh7XuM=',
  'subject-agreement': 'rukPlxjvBjBtFSsFfRxdFNNxTpA3uBTHEKvNyzFOmf0=',
  'tense-why': 'yIDZTTJliRlZUJrjRNQCgcawjZX9j4zbRPOLGYwmzXw=',
  'third-person-s': 'DUWuBbfBa9aYPFr/u1f4nH8Hpw4oPxgR5ePZqk5dMtg=',
  'verb-shape': 'e4z774+5qlkqjBhdmpfBFgSlnjTbYt5YGKhyCaODRVc=',
  'habit-reason': 'GYPWGngib3RiCsLP1NOSf8tjGaNjZUkacPKUvp26DBw=',
  'habit-contrast': 'bLVa19D79qV3XaDr9M4MeJXD3OF+RUrgkooXnKEDWt8=',
  'third-person-reason': 'e0vbrKDuG5Z+TDTbPSiQSG1nx3gotgQYkoJkPje69y8=',
};
const byText = new Map<string, Cue>(Object.entries(tutorLines).map(([id, text]) => [text, id as Cue]));
export interface TutorCues {
  play(text: string, signal: AbortSignal, ended: () => void): Promise<number> | undefined;
  prepare?(text: string, signal: AbortSignal): Promise<boolean>;
  meter?(track: MediaStreamTrack): SpeechMeter | undefined;
  hold?(track: MediaStreamTrack): HeldSpeech | undefined;
  dispose(): void;
}
export interface SpeechMeter {
  level(): number | undefined;
  close(): void;
}

/** Read the existing microphone locally. No connection to the speaker,
 * retained samples, additional permission or second microphone stream. */
function speechMeter(audio: AudioContext, track: MediaStreamTrack): SpeechMeter {
  const source = audio.createMediaStreamSource(new MediaStream([track]));
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  const frame = new Float32Array(analyser.fftSize);
  source.connect(analyser);
  let sampled = -1;
  return {
    level() {
      if (audio.state !== 'running' || audio.currentTime <= sampled || track.readyState !== 'live'
        || !track.enabled || track.muted) return;
      sampled = audio.currentTime;
      analyser.getFloatTimeDomainData(frame);
      let sum = 0;
      for (let i = 0; i < frame.length; i++) sum += frame[i]! ** 2;
      frame.fill(0);
      return Math.sqrt(sum / frame.length);
    },
    close() { source.disconnect(); analyser.disconnect(); },
  };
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
  async function prepare(id: Cue, signal: AbortSignal) {
    const audio = context ??= createContext();
    const decoded = buffers.get(id);
    async function load() {
      if (decoded) return decoded;
      const response = await request(`/tutor-cues/${id}.m4a`, {
        mode: 'same-origin', cache: 'force-cache', integrity: 'sha256-' + digests[id], signal,
      });
      if (!response.ok) throw new Error('Tutor cue unavailable.');
      const bytes = await response.arrayBuffer();
      signal.throwIfAborted();
      const buffer = await audio.decodeAudioData(bytes);
      if (buffer.duration <= 0 || buffer.duration > 12) throw new Error('Invalid tutor cue.');
      return buffer;
    }
    const [buffer] = await Promise.all([load(), audio.state === 'running' ? undefined : audio.resume()]);
    signal.throwIfAborted();
    if (closed || audio.state !== 'running') throw new Error('Tutor audio is suspended.');
    buffers.set(id, buffer);
    return { audio, buffer };
  }
  async function start(id: Cue, signal: AbortSignal, ended: () => void) {
    const { audio, buffer } = await prepare(id, signal);
    signal.throwIfAborted();
    if (closed) throw new Error('Tutor audio is closed.');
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
    meter(track) {
      if (!closed && context?.state === 'running') return speechMeter(context, track);
    },
    async prepare(text, signal) {
      const id = byText.get(text);
      if (!id || closed || signal.aborted || (!buffers.has(id) && saveData())) return false;
      await prepare(id, signal);
      return true;
    },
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
