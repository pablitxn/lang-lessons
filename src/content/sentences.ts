import type { LearningLanguage, SentenceEntry } from '../contracts';
import { PORTUGUESE_SENTENCES } from './sentences-pt';
import { SENTENCES } from './sentences-en';
import { FRENCH_SENTENCES } from './sentences-fr';

export { SENTENCES, FRENCH_SENTENCES, PORTUGUESE_SENTENCES };
export const ALL_SENTENCES: readonly SentenceEntry[] = [...SENTENCES, ...FRENCH_SENTENCES, ...PORTUGUESE_SENTENCES];
export function sentencesForLanguage(language: LearningLanguage = 'en'): readonly SentenceEntry[] { return { en: SENTENCES, fr: FRENCH_SENTENCES, pt: PORTUGUESE_SENTENCES }[language]; }
