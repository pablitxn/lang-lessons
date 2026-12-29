import type { LearningLanguage } from '../contracts';

export const voiceSamples = {
  pt: 'Oi! Vamos praticar um pouco de português hoje?',
  en: 'Hello! Shall we practice together today?',
  fr: 'Bonjour ! On se retrouve à la gare cet après-midi ?',
};

export function plainReading(value: string) {
  return value.replace(/[<>]/gu, ' ').replace(/\s+[·/]\s+/gu, ', ').trim();
}

/** Identify the same piece of course material across typography and whitespace changes. */
export function readingKey(language: LearningLanguage, text: string) {
  return language + '/' + plainReading(text).normalize('NFC').replace(/[‘’]/gu, "'").replace(/\s+/gu, ' ').toLowerCase();
}

export async function readingId(language: LearningLanguage, text: string) {
  const bytes = new TextEncoder().encode(readingKey(language, text));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}
