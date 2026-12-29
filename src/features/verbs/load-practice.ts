import type { DictionaryEntry, LearningLanguage, VerbEntry, VerbMode } from '../../contracts';
import type { VerbPhoto } from '../../content/verb-photo';

export interface VerbPracticeData {
  readonly verbs: readonly VerbEntry[];
  readonly photos: readonly VerbPhoto[];
  readonly dictionary: ReadonlyMap<string, DictionaryEntry>;
}

// Keep import sites distinct so production preloads stay within the selected language.
const loaders = {
  en: {
    verbs: async () => (await import('../../content/verbs-en')).VERBS,
    photos: async () => (await import('../../content/verb-photos-en')).VERB_PHOTOS,
    dictionary: async () => (await import('./dictionary/english')).entries,
  },
  pt: {
    verbs: async () => (await import('../../content/verbs-pt')).PORTUGUESE_VERBS,
    photos: async () => (await import('../../content/verb-photos-pt')).PORTUGUESE_VERB_PHOTOS,
    dictionary: async () => (await import('./dictionary/portuguese')).entries,
  },
  fr: {
    verbs: async () => (await import('../../content/verbs-fr')).FRENCH_VERBS,
    photos: async () => (await import('../../content/verb-photos-fr')).FRENCH_VERB_PHOTOS,
    dictionary: async () => (await import('./dictionary/french')).entries,
  },
};

// Standalone lesson mounts use React.use and need a stable promise per selection.
const collections = new Map<string, Promise<VerbPracticeData>>();
export function loadVerbPractice(language: LearningLanguage, mode: VerbMode): Promise<VerbPracticeData> {
  const key = `${language}:${mode}`;
  const cached = collections.get(key);
  if (cached) return cached;
  const loader = loaders[language];
  const request = Promise.all([loader.verbs(), mode === 'verb-image' ? loader.photos() : [], loader.dictionary()])
    .then(([verbs, photos, dictionary]) => ({ verbs, photos, dictionary }));
  collections.set(key, request);
  void request.catch(() => collections.delete(key));
  return request;
}
