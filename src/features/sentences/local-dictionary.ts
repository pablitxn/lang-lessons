import type { LearningLanguage } from '../../contracts';
import { VERBS } from '../../content/verbs-en';
import { FRENCH_VERBS } from '../../content/verbs-fr';
import { entries as english } from '../verbs/dictionary/english';
import { entries as french } from '../verbs/dictionary/french';
import { lookupVerbInPractice } from '../verbs/dictionary/lookup';

/** Synchronous lookup for consumers with both languages already available. */
export function lookupVerb(language: LearningLanguage, normalized: string, draft = '') {
  const practice = language === 'fr'
    ? { verbs: FRENCH_VERBS, dictionary: french }
    : { verbs: VERBS, dictionary: english };
  return lookupVerbInPractice(practice, language, normalized, draft);
}
