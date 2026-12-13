import { photosForLanguage, verbsForLanguage } from '../../content/verbs';
import * as practice from './practice-session';

export type { VerbSession, VerbSessionSnapshot } from './practice-session';
export type VerbSessionOptions = Omit<practice.VerbSessionOptions, 'practice'>;

/** Synchronous entry point for callers that already have both curricula. */
export function createVerbSession(options: VerbSessionOptions) {
  return practice.createVerbSession({
    ...options,
    get claimUtterance() { return options.claimUtterance; },
    practice: {
      verbs: verbsForLanguage(options.language),
      photos: options.mode === 'verb-image' ? photosForLanguage(options.language) : [],
    },
  });
}
