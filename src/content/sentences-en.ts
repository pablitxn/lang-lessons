import type { SentenceEntry } from '../contracts';
import { authoredTense } from './authored-tense';
import { difficulty, indexEnglishContexts } from './sentence-data';
import sentenceReference from '../../content/en-wp-03/sentences.json' with { type: 'json' };

indexEnglishContexts(sentenceReference.sentences);

/** Alternatives are rubric examples; unlisted grammatical equivalents remain valid. */
export const SENTENCES: readonly SentenceEntry[] = sentenceReference.sentences.map(sentence => ({
  id: sentence.id,
  spanish: sentence.prompt_es,
  difficulty: {
    grammar: difficulty(sentence.difficulty.grammar),
    vocabulary: difficulty(sentence.difficulty.vocabulary),
  },
  alternatives: sentence.accepted_examples.map(example => ({
    text: example.text,
    tense: authoredTense(example.tense),
    explanation: `${example.structure}. ${example.meaning}`,
  })),
  hintSeeds: sentence.hint_intents,
  explanationRubric: {
    structure: 'Explain the finite verb/auxiliary construction actually used in the accepted response. A correct tense name alone is insufficient.',
    meaning: sentence.meaning_requirements.join(' '),
    usage: 'Explain why the actual construction fits the Spanish sentence. Accept plausible readings without requiring unstated context, including either perfect aspect for the since-2020 residence prompt. When Spanish omits the subject, accept any subject compatible with the conjugation and English agreement; example pronouns are not exclusive.',
  },
}));
