import { getFormGuidance, getVerbForms, type FrenchVerbEntry, type PracticeVerbForm, type VerbEntry } from '../../contracts';

export function frenchPresent(verb: FrenchVerbEntry) {
  return verb.presentConjugation.map(({ pronoun, form }) => {
    if (pronoun === 'je' && /^[aeiouyéèêîôûœ]/iu.test(form)) return `j’${form}`;
    return /['’]$/u.test(pronoun) ? `${pronoun}${form}` : `${pronoun} ${form}`;
  }).join(' · ');
}

export function FrenchVerbNotes({ verb }: { verb: FrenchVerbEntry }) {
  return <details className="verb-conjugation" lang="es">
    <summary>Conjugación y notas</summary>
    <p><strong>Presente</strong> <span lang="fr">{frenchPresent(verb)}</span></p>
    <p><strong>Auxiliar del passé composé</strong> <span lang="fr">{verb.auxiliary}</span></p>
    <ul>{verb.notes.map(note => <li key={note}>{note}</li>)}</ul>
  </details>;
}

/** A compact reference of the forms the learner has just completed. */
export function VerbFormSummary({ verb }: { verb: VerbEntry }) {
  const labels: Record<PracticeVerbForm, string> = { base: 'Base', past: 'Past', participle: verb.language === 'fr' ? 'Participio' : 'Participle', infinitive: 'Infinitivo', present: 'Presente · je' };
  return <dl className="dictionary-forms" aria-label={verb.language === 'fr' ? 'Formas del verbo' : 'Verb forms'}>
    {getVerbForms(verb).map(form => <div key={form}>
      <dt>{labels[form]}</dt>
      <dd lang={verb.language ?? 'en'}>{getFormGuidance(verb, form)?.accepted.join(' / ')}</dd>
    </div>)}
  </dl>;
}
