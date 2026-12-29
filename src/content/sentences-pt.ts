import { PORTUGUESE_TENSES, type SentenceEntry } from '../contracts';
import { difficulty } from './sentence-data';
import { portugueseTenses } from './portuguese-tenses';
import { tenseFocus } from './tense-focus';
import reference from '../../content/pt/sentences.json' with { type: 'json' };

export const PORTUGUESE_SENTENCES: readonly SentenceEntry[] = reference.sentences.map(sentence => {
  const focus = tenseFocus(sentence.id);
  const alternatives = sentence.alternatives.map(example => {
    const tense = PORTUGUESE_TENSES.find(id => id === example.tense);
    if (!tense) throw new Error('Unexpected Brazilian Portuguese construction for ' + sentence.id);
    return { ...example, tense };
  });
  return {
    ...sentence, language: 'pt', alternatives,
    difficulty: { grammar: difficulty(sentence.difficulty.grammar), vocabulary: difficulty(sentence.difficulty.vocabulary) },
    hintSeeds: [
      'Identificá quién realiza la acción y en qué momento ocurre.',
      'Revisá la concordancia con el sujeto y cómo se unen las preposiciones con los artículos.',
      'Comprobá los acentos, la negación y el orden de las palabras.',
    ],
    explanationRubric: {
      structure: 'Explicá la estructura que usaste y cómo concuerda con el sujeto. ' + (focus ? 'Centrate en la acción de ' + focus + '.' : 'Identificá la acción principal.'),
      meaning: 'Conservá el sentido de «' + sentence.spanish + '».',
      usage: 'Aceptá variantes naturales del portugués brasileño. Clasificá la construcción realmente utilizada. Una referencia posible es ' + portugueseTenses[alternatives[0]!.tense].label + '.',
    },
  };
});
