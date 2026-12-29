import { PORTUGUESE_TENSES, type PortugueseTense, type PortugueseVerbEntry } from '../contracts';
import reference from '../../content/pt/verbs.json' with { type: 'json' };
import { portugueseTenses } from './portuguese-tenses';

const practiceForms: Partial<Record<PortugueseTense, keyof PortugueseVerbEntry['forms']>> = {
  'pt-presente': 'present', 'pt-mais-que-perfeito': 'participle', 'pt-futuro-proximo': 'infinitive',
};

export const PORTUGUESE_VERBS: readonly PortugueseVerbEntry[] = reference.verbs.map(verb => {
  const examples = verb.tenseExamples;
  return {
    ...verb, language: 'pt', auxiliary: 'ter', id: verb.id as `pt-${string}`,
    examples: {
      infinitive: [examples['pt-futuro-proximo'].text],
      present: [examples['pt-presente'].text],
      participle: [examples['pt-mais-que-perfeito'].text],
    },
    tenseExamples: PORTUGUESE_TENSES.map(tense => {
      const family = practiceForms[tense];
      return { ...examples[tense], tense, explanation: portugueseTenses[tense].practice, ...(family ? { family } : {}) };
    }),
  };
});
