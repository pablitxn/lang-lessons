import type { LearningLanguage, SentenceEntry } from '../contracts';
import { SENTENCES } from './sentences-en';
import { FRENCH_SENTENCES } from './sentences-fr';

export { SENTENCES, FRENCH_SENTENCES };
export const ALL_SENTENCES: readonly SentenceEntry[] = [...SENTENCES, ...FRENCH_SENTENCES];
export function sentencesForLanguage(language: LearningLanguage = 'en'): readonly SentenceEntry[] { return language === 'fr' ? FRENCH_SENTENCES : SENTENCES; }
