import type { LearningLanguage, SentenceEntry } from '../contracts';

// Separate import sites keep Vite's production module preloads language-specific.
const loaders = {
  pt: async () => (await import('./sentences-pt')).PORTUGUESE_SENTENCES,
  en: async () => (await import('./sentences-en')).SENTENCES,
  fr: async () => (await import('./sentences-fr')).FRENCH_SENTENCES,
};

// Standalone lesson mounts use React.use, which needs a stable promise per language.
const collections = new Map<LearningLanguage, Promise<readonly SentenceEntry[]>>();
export function loadSentences(language: LearningLanguage) {
  const cached = collections.get(language);
  if (cached) return cached;
  const request = loaders[language]();
  collections.set(language, request);
  void request.catch(() => collections.delete(language));
  return request;
}
