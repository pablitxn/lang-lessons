import type { LearningLanguage } from '../contracts';

/** Each call supplies all three labels, keeping dynamic text beside its control. */
export function copyFor(language: LearningLanguage = 'en') {
  return (english: string, french: string, portuguese: string) =>
    language === 'pt' ? portuguese : language === 'fr' ? french : english;
}
