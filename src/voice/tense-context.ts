import type { SentenceEntry, Tense } from '../contracts';

/** Match only the accepted wording. A lesson's target tense cannot rule out
 * another grammatical translation or disambiguate a shared surface form. */
export function referenceTenses(sentence: SentenceEntry, translation: string): Tense[] {
  const key = (s: string) => s.normalize('NFC').toLowerCase().replace(/’/g, "'").replace(/[¿?¡!.,]/g, ' ').trim().replace(/\s+/g, ' ');
  const accepted = key(translation);
  return [...new Set(sentence.alternatives.filter(a => key(a.text) === accepted).map(a => a.tense))];
}

export function spokenWords(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]+/g, ' ').trim();
}

const terms: Record<string, string> = {
  presente: 'present', pasado: 'past', futuro: 'future', perfecto: 'perfect', continuo: 'continuous',
  progresivo: 'continuous', progressive: 'continuous',
};

export function tensePhrase(words: string) {
  return words.replace(/^(?:(?:yo )?(?:use|utilice|elegi|he usado|uso|estoy usando|mi respuesta es|es|seria|esta en|(?:el )?tiempo(?: verbal)?(?: que (?:use|elegi))? es|i used|i chose|i m using|the tense is|it is|it s) )?(?:(?:en|el|the) )?/, '')
    .replace(/^simple (past|present|future)\b/, '$1 simple');
}

/** A single stated label can guide a follow-up or flag conflicting claims.
 * It cannot establish an audio result. Abstain on contrasts and corrections. */
export function tenseClaim(text: string) {
  const words = spokenWords(text);
  if (!words || /\b(no|not|pero|but|perdon|sorry|digo|mejor|quise|mean|rather|actually|correction|corrijo|instead|sino|espera)\b/.test(words)) return;
  const phrase = tensePhrase(words);
  const label = /^(presente?|past|pasado|futur[eo]) (simple|going to|perfecto?(?: (?:continuo|continuous|progresivo|progressive))?|continuous|continuo|progresivo|progressive)\b/.exec(phrase);
  if (!label) return;
  const rest = phrase.slice(label[0].length).trim();
  if (/\b(presente?|past|pasado|futur[eo]|going to|o sea)\b/.test(rest)) return;
  return { tense: label[0].split(' ').map(word => Object.hasOwn(terms, word) ? terms[word] : word).join('-'), rest };
}
