import { getFormGuidance, getVerbForms } from '../contracts';
import type { LessonTask } from './lesson-request';
import { requestsAnswer } from './answer-request';
import { spokenWords } from './tense-context';

const excerpt = (text: string) => text.replace(/[<>\p{Cc}]/gu, ' ').trim().slice(0, 360);

/** Only the learner-facing task goes into the conversational context. */
export function liveLesson(task: LessonTask, wording?: string | null) {
  if (task.mode === 'sentence') {
    return JSON.stringify({
      task: task.stage, spanish: excerpt(task.sentence.spanish),
      ...(task.stage !== 'translation' && wording && wording.length <= 320 && !/[<>\p{Cc}]/u.test(wording)
        ? { learnerWording: wording } : {}),
    });
  }
  const { verb } = task;
  return JSON.stringify({
    ...(task.mode === 'verb-image' ? { photo: excerpt(verb.image.alt) }
      : { visibleVerb: 'lemma' in verb ? verb.lemma : verb.forms.base.accepted[0] }),
    practice: verb.language === 'pt' ? 'meaning, infinitive, eu present, participle, own examples'
      : verb.language === 'fr' ? 'meaning, infinitive, je present, past participle, own examples'
      : 'meaning, base, simple past, past participle, own examples',
  });
}

const verdict = /\b(aprobaste|completaste|puntaje|aprovado|pontuacao|voce acertou|passed|failed)\b/;
const solution = /\b(la respuesta es|se traduce como|the answer is|la reponse est|a resposta e|a traducao e)\b/;
const tense = /\b(presente?|passe|pasado|futur[oe]?|past|perfect[oa]?|continu(?:o|ous)|progresivo|auxiliar[y]?|partici(?:pe|pio|ple)|imparfait|subjuntivo|imperfeito|perfeito|progressivo|condi[ct]ion(?:al|nel)|plus que parfait|preterito|imperfecto|pluscuamperfecto|gerundio)\b/;
const tokens = (text: string) => ' ' + text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';

export function safeTutorLine(text: string) {
  return !!text.trim() && text.length <= 600 && !/[<>\p{Cc}]|```|https?:|base64|\\u[0-9a-f]{4}/iu.test(text)
    && !verdict.test(spokenWords(text));
}

/** Screen the cumulative spoken caption, independently of explicit written
 * hints. This can stop a stream but cannot retract audio already rendered. */
export function safeDiscussion(task: LessonTask) {
  const hidden = new Set<string>();
  const supplied = new Set<string>();
  const translating = task.mode === 'sentence' && task.stage === 'translation';
  if (translating) {
    for (const { text } of task.sentence.alternatives) {
      const words = spokenWords(text).split(' ');
      const size = Math.min(2, words.length);
      for (let i = 0; i + size <= words.length; i++) {
        const phrase = words.slice(i, i + size).join(' ');
        // These French function words also occur in ordinary Spanish
        // explanations. The neighboring answer words remain protected.
        if (task.sentence.language === 'fr' && words.length > size && /^(?:de|a) la$/.test(phrase)) continue;
        hidden.add(phrase);
      }
    }
  } else if (task.mode !== 'sentence') {
    const forms = getVerbForms(task.verb);
    for (const key of forms) {
      const visible = task.mode === 'verb-visible' && key === forms[0];
      for (const answer of getFormGuidance(task.verb, key)?.accepted ?? []) {
        (visible ? supplied : hidden).add(tokens(answer).trim());
      }
    }
  }
  // A teacher can refer to a form the learner just tried. Remember only
  // which forms were heard on this exercise. This never updates evidence.
  let tail = '', current = '', requested = false;
  const canQuote = (form: string) => supplied.has(form) || current.includes(' ' + form + ' ');
  function hear(fragment: string, newTurn = false) {
    if (newTurn) {
      if (task.mode !== 'sentence') for (const form of hidden) if (canQuote(form)) supplied.add(form);
      tail = '';
    }
    // Live may still be completing an input word during the first output
    // fragments. Do not permanently unlock "mange" on the way to "manger".
    tail = (tail + fragment).slice(-512);
    requested = requestsAnswer(tail);
    if (task.mode !== 'sentence') current = tokens(tail);
  }
  function allow(text: string): boolean | 'pending' {
    if (!safeTutorLine(text)) return false;
    if (requested) return true;
    const words = spokenWords(text);
    if (solution.test(words) || translating && tense.test(words)) return false;
    const padded = translating ? ' ' + words + ' ' : tokens(text);
    for (const phrase of hidden) {
      const match = ' ' + phrase + ' ';
      if (!phrase || !padded.includes(match) || canQuote(phrase)) continue;
      // The same prefix can arrive split on output. Wait for the next
      // fragment only if a longer word the learner supplied is possible.
      if (!translating && /[\p{L}\p{N}]$/u.test(text) && padded.indexOf(match) === padded.length - match.length
        && [...supplied, ...hidden].some(form => form.startsWith(phrase) && canQuote(form))) return 'pending';
      return false;
    }
    return true;
  }
  return { hear, allow };
}
