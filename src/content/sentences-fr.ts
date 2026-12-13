import type { SentenceEntry, Tense } from '../contracts';
import { difficulty } from './sentence-data';
import frenchSentenceReference from '../../content/fr/sentences.json' with { type: 'json' };

export const FRENCH_SENTENCES: readonly SentenceEntry[] = frenchSentenceReference.sentences.map(sentence => ({
  ...sentence, language: 'fr',
  difficulty: { grammar: difficulty(sentence.difficulty.grammar), vocabulary: difficulty(sentence.difficulty.vocabulary) },
  alternatives: sentence.alternatives.map(example => ({ ...example, tense: example.tense as Tense })),
}));
