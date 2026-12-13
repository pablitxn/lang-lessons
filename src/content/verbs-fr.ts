import type { FrenchVerbEntry, Tense } from '../contracts';
import frenchVerbReference from '../../content/fr/verbs.json' with { type: 'json' };

/** French has its own pedagogical forms, conjugation tables and Spanish explanations. */
export const FRENCH_VERBS: readonly FrenchVerbEntry[] = frenchVerbReference.verbs.map(verb => ({
  ...verb,
  id: verb.id as `fr-${string}`,
  language: 'fr',
  auxiliary: verb.auxiliary as FrenchVerbEntry['auxiliary'],
  tenseExamples: verb.tenseExamples.map(({ family, ...example }) => ({ ...example, tense: example.tense as Tense, ...(family ? { family: family as 'infinitive' | 'present' | 'participle' } : {}) })),
}));
