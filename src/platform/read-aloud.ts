import type { LearningLanguage } from '../contracts';
import { plainReading } from '../foundation/reading-lines';
import type { ReadingSpeed, ReadingVoice } from '../foundation/voice-preferences';
import { createLessonAudio } from './lesson-audio';

export type ReadingLanguage = LearningLanguage | 'es';
export type { ReadingSpeed } from '../foundation/voice-preferences';
type ReadingError = 'unsupported' | 'no-voice' | 'failed';
type Status = 'loading' | 'playing' | ReadingError;
type Engine = Pick<SpeechSynthesis, 'getVoices' | 'speak' | 'cancel' | 'addEventListener' | 'removeEventListener'>;
type SpeechHost = { speechSynthesis?: Engine; SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance };

const locales = { en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', es: 'es-ES' };
// Some systems list novelty voices before their ordinary reading voices.
const preferred = { en: 'Samantha', fr: 'Thomas', pt: 'Luciana', es: 'Mónica' };

export function readingVoice(voices: readonly SpeechSynthesisVoice[], language: ReadingLanguage) {
  let best: SpeechSynthesisVoice | undefined;
  let score = -1;
  for (const voice of voices) {
    const locale = voice.lang.replaceAll('_', '-').toLowerCase();
    if (!voice.localService || locale.split('-')[0] !== language) continue;
    if (language === 'pt' && locale !== 'pt-br') continue;
    const rank = (locale === locales[language].toLowerCase() ? 8 : 0)
      + (voice.default ? 4 : 0) + (/\b(enhanced|premium|natural)\b/i.test(voice.name) ? 2 : 0)
      + (voice.name === preferred[language] ? 1 : 0);
    if (rank > score) { best = voice; score = rank; }
  }
  return best;
}

/** One explicit reading at a time. Never use a remote or wrong-language default for learner text. */
export function createReadAloud(host: () => SpeechHost = () => window, live = createLessonAudio()) {
  const listeners = new Set<() => void>();
  let current: { owner: string; status: Status; release(): void } | undefined;

  function notify() { for (const listener of listeners) listener(); }
  function stop(owner?: string) {
    if (!current || (owner !== undefined && owner !== current.owner)) return;
    const previous = current;
    current = undefined;
    previous.release();
    notify();
  }
  function toggle(owner: string, value: string, language: ReadingLanguage, speed: ReadingSpeed, voice: ReadingVoice = 'device',
    part?: { index: number; onEnd(): void }) {
    const stopping = current?.owner === owner && (current.status === 'loading' || current.status === 'playing');
    stop();
    // Keep dictionary and learner text plain even on engines that accept speech markup.
    const text = plainReading(value);
    if (stopping || speed === 'off' || !text) return;

    let remote: AbortController | undefined;
    let engine: Engine | undefined;
    let Utterance: typeof SpeechSynthesisUtterance;
    let utterance: SpeechSynthesisUtterance | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const request = {
      owner, status: 'loading' as Status,
      release() {
        clearTimeout(timer);
        remote?.abort();
        engine?.removeEventListener?.('voiceschanged', start);
        if (utterance) {
          utterance.onend = utterance.onerror = utterance.onstart = null;
          try { engine?.cancel(); } catch { /* A closed document may have lost its speech engine. */ }
        }
      },
    };
    current = request;
    notify();

    function fail(status: ReadingError) {
      if (current !== request) return;
      current = undefined;
      request.release();
      current = { owner, status, release: () => clearTimeout(timer) };
      timer = setTimeout(() => stop(owner), 7000);
      notify();
    }

    function start() {
      if (current !== request || !engine || utterance) return;
      try {
        const voices = engine.getVoices();
        if (!voices.length) return; // A cold browser can populate its voice list asynchronously.
        // Cast distinct local voices when available, retaining the same language and privacy filters.
        let candidates = voices;
        let voice = readingVoice(candidates, language);
        for (let i = 0; i < (part?.index ?? 0) && voice; i++) {
          const selected = voice;
          candidates = candidates.filter(item => item !== selected);
          voice = readingVoice(candidates, language);
        }
        voice ??= readingVoice(voices, language);
        if (!voice) return fail('no-voice');
        engine.removeEventListener('voiceschanged', start);
        clearTimeout(timer);
        utterance = new Utterance(text);
        utterance.voice = voice;
        utterance.lang = voice.lang.replaceAll('_', '-');
        utterance.rate = speed === 'slow' ? 0.75 : 1;
        utterance.onstart = () => {
          if (current !== request) return;
          clearTimeout(timer);
          // A missing terminal event must not leave the stop button stuck indefinitely.
          timer = setTimeout(() => fail('failed'), 10000 + text.length * 180);
          request.status = 'playing';
          notify();
        };
        utterance.onend = () => {
          if (current !== request) return;
          utterance = undefined;
          stop(owner);
          part?.onEnd();
        };
        utterance.onerror = () => fail('failed');
        timer = setTimeout(() => fail('failed'), 8000);
        engine.speak(utterance);
      } catch { fail('failed'); }
    }

    if (voice !== 'device' && language !== 'es') {
      remote = new AbortController();
      void live.play({ language, text, voice, speed }, remote.signal, () => {
        if (current !== request) return;
        request.status = 'playing';
        notify();
      }).then(() => {
        if (current !== request) return;
        stop(owner);
        part?.onEnd();
      }, () => fail('failed'));
      return;
    }
    try {
      const browser = host();
      engine = browser.speechSynthesis;
      if (!engine || !browser.SpeechSynthesisUtterance) return fail('unsupported');
      Utterance = browser.SpeechSynthesisUtterance;
      engine.addEventListener('voiceschanged', start);
      timer = setTimeout(() => fail('no-voice'), 2500);
      start();
    } catch { fail('failed'); }
  }

  return {
    toggle, stop,
    reset() { stop(); live.clear(); },
    status: (owner: string) => current?.owner === owner ? current.status : undefined,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
