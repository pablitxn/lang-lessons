import type { LearningLanguage, LessonMode } from '../contracts';
import type { LessonRenderer } from './LessonSession';

export type LessonFactory = (mode: LessonMode, language: LearningLanguage, preparePicture: boolean) => Promise<LessonRenderer>;
export type LessonLoader = (mode: LessonMode, language: LearningLanguage, action?: 'enter') => Promise<LessonRenderer>;

/** A picture renderer also owns one randomized opening round. Never cache a session or a draft. */
export function createLessonLoader(load: LessonFactory): LessonLoader {
  const requests = new Map<string, Promise<LessonRenderer>>();
  const visitedPictures = new Set<LearningLanguage>();
  return (mode, language, action) => {
    const key = `${language}:${mode}`;
    // Later visits normally restore a draft. Avoid fetching a new random photo on every return home.
    const preparePicture = mode === 'verb-image' && !visitedPictures.has(language);
    let request = requests.get(key);
    if (!request) {
      request = load(mode, language, preparePicture);
      requests.set(key, request);
      void request.catch(() => { if (requests.get(key) === request) requests.delete(key); });
    }
    if (preparePicture && action === 'enter') {
      visitedPictures.add(language);
      requests.delete(key);
    }
    return request;
  };
}

interface NetworkHints { saveData?: boolean; effectiveType?: string; downlink?: number }
export function networkHints() {
  return (navigator as Navigator & { connection?: NetworkHints }).connection;
}

/** Touch has no hover lead time. Limit background transfers to fast connections. */
export function touchPreparation(preferred: LessonMode, connection?: NetworkHints): LessonMode[] {
  if (!connection || connection.saveData || connection.effectiveType !== '4g' || (connection.downlink ?? 0) < 5) return [];
  // The two verb modes share their modules. Only the preferred picture course
  // should speculate on a photograph and its ledger.
  return preferred === 'sentence' ? ['sentence', 'verb-visible'] : [preferred, 'sentence'];
}
