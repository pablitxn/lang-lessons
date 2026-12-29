import { getFormGuidance, getVerbForms, type LearningLanguage, type VerbEntry } from '../../../contracts';
import type { VerbPracticeData } from '../load-practice';

// Index only static curriculum forms. Never retain the learner's word or draft.
const forms = {
  en: new WeakMap<readonly VerbEntry[], Map<string, VerbEntry | null>>(),
  pt: new WeakMap<readonly VerbEntry[], Map<string, VerbEntry | null>>(),
  fr: new WeakMap<readonly VerbEntry[], Map<string, VerbEntry | null>>(),
};

function formIndex(verbs: readonly VerbEntry[], language: LearningLanguage) {
  const cached = forms[language].get(verbs);
  if (cached) return cached;
  const index = new Map<string, VerbEntry | null>();
  for (const verb of verbs) {
    const spellings = new Set<string>();
    for (const form of getVerbForms(verb)) {
      for (const value of getFormGuidance(verb, form)?.accepted ?? []) spellings.add(value.toLocaleLowerCase(language));
    }
    // The same spelling across forms of one verb is fine. Across verbs it is ambiguous.
    for (const spelling of spellings) index.set(spelling, index.has(spelling) ? null : verb);
  }
  forms[language].set(verbs, index);
  return index;
}

/** Only unambiguous forms can use a reviewed curriculum entry. */
export function lookupVerbInPractice(practice: Pick<VerbPracticeData, 'verbs' | 'dictionary'>, language: LearningLanguage, normalized: string, draft: string) {
  const verb = formIndex(practice.verbs, language).get(normalized);
  if (!verb) return null;
  const entry = practice.dictionary.get(verb.id);
  return entry ? { verb, entry, usage: usageInDraft(language, normalized, draft) } : null;
}

/** Recognize a few common uses locally. Ambiguous repetitions stay general. */
function usageInDraft(language: LearningLanguage, word: string, draft: string) {
  const words: readonly string[] = draft.normalize('NFC').toLocaleLowerCase(language).match(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu) ?? [];
  const index = words.indexOf(word);
  if (index < 0 || index !== words.lastIndexOf(word)) return;
  const following = words.slice(index + 1).join(' ');
  if (language === 'pt') {
    if (/^(?:vou|vai|vamos|vão)$/u.test(word) && /^[\p{L}]+[aei]r\b/u.test(following)) {
      return 'Aquí ir acompaña a un infinitivo para hablar de un plan o una previsión.';
    }
    return;
  }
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
