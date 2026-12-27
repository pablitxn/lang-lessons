import type { FrenchVerbEntry } from '../contracts';

export function frenchPresent(verb: FrenchVerbEntry, format: 'written' | 'spoken' = 'written') {
  return verb.presentConjugation.flatMap(({ pronoun, form }) => {
    const subjects = format === 'spoken' ? pronoun.split(/\s*\/\s*/u) : [pronoun];
    return subjects.map(subject => {
      if (subject === 'je' && /^[aeiouyéèêîôûœ]/iu.test(form)) return `j’${form}`;
      return /['’]$/u.test(subject) ? `${subject}${form}` : `${subject} ${form}`;
    });
  }).join(format === 'spoken' ? ', ' : ' · ');
}
