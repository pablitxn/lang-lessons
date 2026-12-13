import type { Difficulty, SentenceEntry, SentenceTenseSelection } from '../../contracts';
import { SENTENCES, sentencesForLanguage } from '../../content/sentences';
import * as practice from './practice-session';

export { TRANSLATION_HINTS, guardTranslationHint, type SentenceLessonSnapshot, type SentenceSession } from './practice-session';
export interface SentenceSessionOptions extends Omit<practice.SentenceSessionOptions, 'sentences'> {
  sentences?: readonly SentenceEntry[];
}

/** Synchronous entry point for callers that already have both curricula. */
export function createSentenceSession(options: SentenceSessionOptions) {
  return practice.createSentenceSession({ ...options, sentences: options.sentences ?? sentencesForLanguage(options.language) });
}

export function matchingSentences(difficulty: Difficulty, sentences = SENTENCES, tense: SentenceTenseSelection = 'all') {
  return practice.matchingSentences(difficulty, sentences, tense);
}
