import type { LearningLanguage } from '../../contracts';
import { PORTUGUESE_VERBS } from '../../content/verbs-pt';
import { entries as portuguese } from '../verbs/dictionary/portuguese';
import { VERBS } from '../../content/verbs-en';
import { FRENCH_VERBS } from '../../content/verbs-fr';
import { entries as english } from '../verbs/dictionary/english';
import { entries as french } from '../verbs/dictionary/french';
import { lookupVerbInPractice } from '../verbs/dictionary/lookup';

/** Synchronous lookup for consumers with all languages already available. */
export function lookupVerb(language: LearningLanguage, normalized: string, draft = '') {
  const practice = language === 'pt' ? { verbs: PORTUGUESE_VERBS, dictionary: portuguese } : language === 'fr'
    ? { verbs: FRENCH_VERBS, dictionary: french }
    : { verbs: VERBS, dictionary: english };
  return lookupVerbInPractice(practice, language, normalized, draft);
}
