import type { SentenceEntry, Tense } from '../contracts';
import { referenceTenses, spokenWords, tenseClaim, tensePhrase } from './tense-context';
import { tutorLines, type SpeechMeter, type TutorCues } from './tutor-cues';

const formation: Partial<Record<Tense, keyof typeof tutorLines>> = {
  'present-simple': 'present-simple-form', 'present-continuous': 'present-continuous-form',
  'present-perfect': 'present-perfect-form', 'present-perfect-continuous': 'present-perfect-continuous-form',
  'past-simple': 'simple-past-form', 'past-continuous': 'past-continuous-form',
  'past-perfect': 'past-perfect-form', 'past-perfect-continuous': 'past-perfect-continuous-form',
  'future-simple': 'future-simple-form', 'future-going-to': 'future-going-to-form',
  'future-continuous': 'future-continuous-form', 'future-perfect': 'future-perfect-form',
  'future-perfect-continuous': 'future-perfect-continuous-form',
};

/** Route a few unambiguous intents to reviewed teaching points. Nothing
 * returned here describes a grade or copies a learner's words into speech. */
export function discussionCue(sentence: SentenceEntry, accepted: string) {
  if (sentence.language === 'fr' || !accepted) return;
  const matches = referenceTenses(sentence, accepted);
  const tense = matches.length === 1 ? matches[0] : undefined;
  if (!tense) return;
  const verb = spokenWords(accepted).match(/^(?:he|she|it) ([a-z]+s)\b/)?.[1];
  const regularS = verb && !['is', 'has', 'does', 'was'].includes(verb) && !accepted.includes('?');
  const habit = /\b(cada|siempre|habitualmente|suele|todos los|todas las|a menudo)\b/.test(spokenWords(sentence.spanish));
  return (input: string) => {
    const words = spokenWords(input).replace(/^porque se (agrega|anade)\b/, 'por que se $1');
    if (!words || /\b(repeti|repetir|repeat|stop|para un|espera|perdon|corrijo|mejor dicho|quise|sorry|actually|rather|no|not|pero|instead|but|plural|posesiv\w*)\b/.test(words)) return;
    if (/^(?:por que|como|cuando|why|how|when)\b/.test(words)) {
      if (tense !== 'present-simple'
        || /\b(past|pasado|futur[eo]|perfecto?|continuous|continuo|progressive|progresivo|apostrof[eo]|apostrophe|possessive|contraccion|contraction)\b/.test(words)) return;
      // In streaming Spanish, "una" and the letter S may arrive as "unas".
      const asksAboutS = /\bs\b|\b(?:la|una|termina en) ese\b/.test(words) || /\b(agrega|anade) unas al verbo\b/.test(words);
      if (regularS && asksAboutS && /\b(verbo|verb|tercera|third|agrega|anade|adds?|termina)\b/.test(words)) {
        return tutorLines[/^(por que|why)\b/.test(words) ? 'third-person-reason' : 'third-person-s'];
      }
      const topic = words.replace(/^(why|how|when) (do|does) /, '');
      if (/\b(do|does)\b/.test(topic) && /\b(auxiliar|auxiliary|pregunt\w*|question\w*|usa\w*|use)\b/.test(topic)) {
        return tutorLines['auxiliary-do'];
      }
      if (habit && /\b(rutina|habito|routine|habit)\b/.test(words)) return tutorLines['present-habit'];
      if (/\b(concuerda|concordancia|agreement)\b/.test(words)) return tutorLines['subject-agreement'];
      return;
    }
    const label = tenseClaim(words);
    if (label && label.tense !== tense) {
      if (tense === 'present-simple') return tutorLines[habit && label.tense.startsWith('past-') ? 'habit-contrast' : 'present-simple-time'];
      if (tense === 'past-simple') return tutorLines['simple-past-time'];
      return tutorLines['tense-why'];
    }
    if (label?.rest) {
      if (tense === 'present-simple' && habit && /\b(rutina|habito|routine|habit)\b/.test(label.rest)) {
        return tutorLines['habit-reason'];
      }
      return;
    }
    // The last word can trail the sound by several hundred milliseconds.
    // A follow-up about the actual sentence remains valid across subtypes.
    if (!label) {
      const family = tensePhrase(words);
      if (family === words || !/^(presente?|pasado|past|futur[eo])$/.test(family) || !tense.startsWith(family.slice(0, 3))) return;
    }
    return tutorLines[formation[tense] ?? 'verb-shape'];
  };
}

interface Options {
  choose(text: string): string | undefined;
  cues: TutorCues;
  meter?: SpeechMeter | undefined;
  started(text: string, duration: number): void;
  ended(): void;
}

/** One listener per learner turn. Decode while listening, then play only
 * after a measured pause or server speech stop. Live can win at any time
 * before playback starts. Every asynchronous callback belongs to this turn. */
export function listenForCue({ choose, cues, meter, started, ended }: Options) {
  let audio: AbortController | undefined;
  let text = '', candidate = '';
  let closed = false, playing = false, ready = false, stopped = false;
  let voiced = false, quiet = 0, lastSample = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function stopMeter() {
    clearTimeout(timer);
    meter?.close();
    meter = undefined;
  }
  function cancel() {
    closed = true;
    stopMeter();
    audio?.abort();
    text = '';
  }
  function tryStart() {
    if (closed || playing || !ready || !audio) return;
    if (!stopped && (!voiced || quiet < 360 || performance.now() - lastSample > 120)) return;
    const signal = audio.signal;
    const result = cues.play(candidate, signal, ended);
    if (!result) return cancel();
    ready = false;
    void result.then(seconds => {
      if (closed || signal.aborted) return;
      playing = true;
      stopMeter();
      text = '';
      started(candidate, seconds);
    }, () => { if (!signal.aborted) cancel(); });
  }
  function sample() {
    if (!meter || closed || stopped) return;
    const now = performance.now();
    const elapsed = now - lastSample;
    lastSample = now;
    const level = meter.level();
    if (level === undefined || elapsed > 120) quiet = 0;
    else if (level >= 0.012) { voiced = true; quiet = 0; }
    else if (voiced) quiet += elapsed;
    if (quiet >= 360) tryStart();
    timer = setTimeout(sample, 40);
  }
  if (meter) sample();
  return {
    cancel,
    // Prefer a decoded teaching point to racing the first generated syllable.
    // Old output tails can also arrive while a new learner turn is active.
    deferNative() { return !closed && (ready || (!!candidate && !stopped && voiced && quiet < 100 && performance.now() - lastSample < 120)); },
    stopped() { stopped = true; stopMeter(); tryStart(); },
    input(fragment: string) {
      if (closed || playing) return;
      if (text.length + fragment.length > 420) return cancel();
      text += fragment;
      const next = choose(text) ?? '';
      if (next === candidate) return;
      // Final fragments may invalidate a pending download, but cannot
      // attach a new topic to an utterance already closed by the assessor.
      if (stopped) return cancel();
      audio?.abort();
      ready = false;
      candidate = next;
      if (!next || !cues.prepare) return;
      audio = new AbortController();
      const { signal } = audio;
      void cues.prepare(next, signal).then(ok => {
        if (closed || signal.aborted) return;
        ready = ok;
        tryStart();
      }, () => { /* Keep Live listening if the selected asset is unavailable. */ });
    },
  };
}
