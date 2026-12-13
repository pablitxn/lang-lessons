import { getFormGuidance, getVerbForms, type LearningLanguage } from '../../../contracts';
import type { VerbPracticeData } from '../load-practice';

/** Only unambiguous forms can use a reviewed curriculum entry. */
export function lookupVerbInPractice(practice: Pick<VerbPracticeData, 'verbs' | 'dictionary'>, language: LearningLanguage, normalized: string, draft: string) {
  const candidates = practice.verbs.filter(verb =>
    getVerbForms(verb).some(form => getFormGuidance(verb, form)?.accepted.some(value => value.toLocaleLowerCase(language) === normalized)));
  if (candidates.length !== 1) return null;
  const verb = candidates[0]!;
  const entry = practice.dictionary.get(verb.id);
  return entry ? { verb, entry, usage: usageInDraft(language, normalized, draft) } : null;
}

/** Recognize a few common uses locally. Ambiguous repetitions stay general. */
function usageInDraft(language: LearningLanguage, word: string, draft: string) {
  const words: readonly string[] = draft.normalize('NFC').toLocaleLowerCase(language).match(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu) ?? [];
  const index = words.indexOf(word);
  if (index < 0 || index !== words.lastIndexOf(word)) return;
  const following = words.slice(index + 1).join(' ');
  if (language === 'fr') {
    if (/^(?:prends?|prenons|prenez|prennent|pris)$/u.test(word)
      && /^(?:le|un) (?:train|bus|métro|tramway|taxi)\b/u.test(following)) {
      return 'Con un medio de transporte, prendre significa «tomar» o «viajar en» ese medio.';
    }
    return;
  }
  if (word === 'been' && /^(?:\w+ly )?\w+ing\b/u.test(following)) {
    return 'Been es el participio de be. Delante de un verbo en -ing funciona como auxiliar para expresar una acción en curso.';
  }
  if (/^(?:do|does|did)$/u.test(word)) {
    if (following.startsWith('not ')) return 'Acá funciona como auxiliar para negar la acción del verbo principal.';
    if (/^(?:i|you|he|she|it|we|they) \w+/u.test(following) && (index === 0 || draft.trimEnd().endsWith('?'))) {
      return 'Acá funciona como auxiliar para formar la pregunta. El verbo principal expresa la acción y va en su forma base.';
    }
  }
}
