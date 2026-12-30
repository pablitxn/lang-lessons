import { replyLimit, type SituationLanguage } from '../../content/situation-choices';

// The Web Speech API is optional and still prefixed on some browsers.
interface Dictation {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0?: { transcript?: unknown } }> }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type DictationConstructor = new () => Dictation;
export function dictationEngine(): DictationConstructor | undefined {
  const browser = window as Window & { SpeechRecognition?: DictationConstructor; webkitSpeechRecognition?: DictationConstructor };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}
export function canRecord() {
  return typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';
}

export interface Capture { stop(): void; cancel(): void }
interface CaptureEvents {
  ready(): void;
  fail(message: string): void;
}
const portuguese = {
  denied: 'Acesso ao microfone negado. Permita o uso do microfone no navegador ou responda por escrito.',
  unavailable: 'Microfone indisponível. Confira o dispositivo ou responda por escrito.',
  noSpeech: 'Não ouvi nada. Aproxime-se do microfone e tente novamente.',
  timeout: 'O microfone não iniciou. Confira as permissões e tente de novo.',
};
const french = {
  denied: 'Accès au micro refusé. Autorise le micro dans ton navigateur ou réponds par écrit.',
  unavailable: 'Micro indisponible. Vérifie ton appareil ou réponds par écrit.',
  noSpeech: 'Je n’ai rien entendu. Rapproche-toi du micro et réessaie.',
  timeout: 'Le micro n’a pas démarré. Vérifie les autorisations et réessaie.',
};
const maxTime = 30_000;

export function dictate(Engine: DictationConstructor, events: CaptureEvents & {
  interim(text: string): void; received(text: string): void;
}, language: SituationLanguage = 'fr'): Capture {
  const { denied, unavailable, noSpeech, timeout } = language === 'pt' ? portuguese : french;
  const recognition = new Engine();
  let active = true;
  let timer = window.setTimeout(() => fail(timeout), maxTime);
  function cleanup() {
    active = false;
    window.clearTimeout(timer);
    recognition.onresult = recognition.onend = recognition.onstart = recognition.onerror = null;
    try { recognition.abort(); } catch { /* The browser may already have stopped. */ }
  }
  function fail(message: string) { if (active) { cleanup(); events.fail(message); } }
  function stop() {
    if (!active) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fail(noSpeech), 3500);
    try { recognition.stop(); } catch { fail(noSpeech); }
  }
  recognition.lang = language === 'pt' ? 'pt-BR' : 'fr-FR';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.onstart = () => {
    if (!active) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(stop, maxTime);
    events.ready();
  };
  recognition.onresult = event => {
    if (!active) return;
    const result = event.results?.[0];
    const raw = result?.[0]?.transcript;
    if (typeof raw !== 'string' || !raw.trim()) return;
    const text = raw.trim();
    if (text.length > replyLimit) return fail(language === 'pt' ? 'A resposta é longa demais. Tente uma frase mais curta.' : 'La réponse est trop longue. Essaie une phrase plus courte.');
    if (result?.isFinal !== true) { events.interim(text); return; }
    cleanup();
    events.received(text);
  };
  recognition.onerror = event => {
    const reason = event.error;
    fail(reason === 'not-allowed' ? denied : reason === 'audio-capture' ? unavailable : reason === 'no-speech' ? noSpeech
      : language === 'pt' ? 'Ditado indisponível. Grave a resposta neste dispositivo ou responda por escrito.'
      : 'La dictée est indisponible. Tu peux t’enregistrer sur cet appareil ou écrire ta réponse.');
  };
  recognition.onend = () => fail(noSpeech);
  try { recognition.start(); } catch { cleanup(); throw new Error('Dictation unavailable'); }
  return { stop, cancel: cleanup };
}

function createRecorder(input: MediaStream, preferredType?: string) {
  if (preferredType && MediaRecorder.isTypeSupported?.(preferredType) && new Audio().canPlayType(preferredType)) {
    try { return new MediaRecorder(input, { mimeType: preferredType }); }
    catch { /* The encoder may reject a supported type for this specific stream. */ }
  }
  return new MediaRecorder(input);
}

/** A local alternative to dictation. A late permission grant still owns tracks to release. */
export function recordReply(events: CaptureEvents & { received(blob: Blob): void },
  language: SituationLanguage = 'fr', preferredType?: string): Capture {
  const { denied, unavailable, noSpeech, timeout } = language === 'pt' ? portuguese : french;
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let active = true;
  const chunks: Blob[] = [];
  let timer = window.setTimeout(() => fail(timeout), maxTime);
  function release() { stream?.getTracks().forEach(track => track.stop()); stream = undefined; }
  function cleanup() {
    active = false;
    window.clearTimeout(timer);
    if (recorder) {
      recorder.onstart = recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      if (recorder.state !== 'inactive') try { recorder.stop(); } catch { /* Still release the tracks. */ }
    }
    release();
    chunks.length = 0;
  }
  function fail(message: string) { if (active) { cleanup(); events.fail(message); } }
  function stop() {
    if (!active || !recorder || recorder.state === 'inactive') return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fail(unavailable), 3500);
    try { recorder.stop(); } catch { fail(unavailable); }
    release();
  }
  void navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then(input => {
    stream = input;
    if (!active) { release(); return; }
    const source = createRecorder(stream, preferredType);
    recorder = source;
    // Chrome can return just the WebM header if stopped before the encoder starts.
    source.onstart = () => { if (active && source.state === 'recording') events.ready(); };
    source.ondataavailable = event => { if (active && event.data.size) chunks.push(event.data); };
    source.onerror = () => fail(unavailable);
    source.onstop = () => {
      if (!active) return;
      const blob = new Blob(chunks, { type: source.mimeType || chunks[0]?.type || 'audio/webm' });
      if (!blob.size) return fail(noSpeech);
      cleanup();
      events.received(blob);
    };
    source.start();
    window.clearTimeout(timer);
    timer = window.setTimeout(stop, maxTime);
  }).catch(error => fail(error?.name === 'NotAllowedError' ? denied : unavailable));
  return { stop, cancel: cleanup };
}
