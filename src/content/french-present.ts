import type { FrenchVerbEntry } from '../contracts';

export function frenchPresent(verb: FrenchVerbEntry) {
  return verb.presentConjugation.map(({ pronoun, form }) => {
    if (pronoun === 'je' && /^[aeiouyéèêîôûœ]/iu.test(form)) return `j’${form}`;
    return /['’]$/u.test(pronoun) ? `${pronoun}${form}` : `${pronoun} ${form}`;
  }).join(' · ');
}
