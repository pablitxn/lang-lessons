import { getFormGuidance, getVerbForms, type FrenchVerbEntry, type PracticeVerbForm, type VerbEntry } from '../../contracts';
import { frenchPresent } from '../../content/french-present';
import { SpokenText } from '../../ui/ReadAloud';

export function FrenchVerbNotes({ verb }: { verb: FrenchVerbEntry }) {
  return <details className="verb-conjugation" lang="fr">
    <summary>Conjugaison et remarques</summary>
    <p><strong>Présent</strong> <span lang="fr"><SpokenText language="fr" text={frenchPresent(verb, 'spoken')}>{frenchPresent(verb)}</SpokenText></span></p>
    <p><strong>Auxiliaire du passé composé</strong> <span lang="fr"><SpokenText language="fr" text={verb.auxiliary} /></span></p>
    <ul lang="es">{verb.notes.map(note => <li key={note}>{note}</li>)}</ul>
  </details>;
}

/** A compact reference of the forms the learner has just completed. */
export function VerbFormSummary({ verb }: { verb: VerbEntry }) {
  const labels: Record<PracticeVerbForm, string> = { base: 'Base', past: 'Past', participle: verb.language === 'fr' ? 'Participe passé' : 'Participle', infinitive: 'Infinitif', present: 'Présent · je' };
  return <dl className="dictionary-forms" aria-label={verb.language === 'fr' ? 'Formes du verbe' : 'Verb forms'}>
    {getVerbForms(verb).map(form => <div key={form}>
      <dt>{labels[form]}</dt>
      <dd lang={verb.language ?? 'en'}><SpokenText language={verb.language ?? 'en'} text={getFormGuidance(verb, form)!.accepted.join(' / ')} /></dd>
    </div>)}
  </dl>;
}
