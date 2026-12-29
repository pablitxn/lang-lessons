import {
  languageTags, getFormGuidance, getVerbForms, type FrenchVerbEntry, type PortugueseVerbEntry,
  type PracticeVerbForm, type VerbEntry,
} from '../../contracts';
import { presentConjugation } from '../../content/present-conjugation';
import { SpokenText } from '../../ui/ReadAloud';

export function VerbNotes({ verb }: { verb: FrenchVerbEntry | PortugueseVerbEntry }) {
  if (verb.language === 'pt') return <details className="verb-conjugation" lang="pt-BR">
    <summary>Conjugação e observações</summary>
    <p><strong>Presente</strong> <SpokenText language="pt" text={presentConjugation(verb, 'spoken')}>{presentConjugation(verb)}</SpokenText></p>
    <p><strong>Auxiliar dos tempos compostos</strong> <SpokenText language="pt" text={verb.auxiliary} /></p>
    <ul lang="es">
      {verb.notes.map(note => <li key={note}>{note}</li>)}
      <li>Con você y a gente usá la misma forma que con ele o ela. Vós aparece como referencia y es poco usual en la conversación en Brasil.</li>
    </ul>
  </details>;
  return <details className="verb-conjugation" lang="fr">
    <summary>Conjugaison et remarques</summary>
    <p><strong>Présent</strong> <span lang="fr"><SpokenText language="fr" text={presentConjugation(verb, 'spoken')}>{presentConjugation(verb)}</SpokenText></span></p>
    <p><strong>Auxiliaire du passé composé</strong> <span lang="fr"><SpokenText language="fr" text={verb.auxiliary} /></span></p>
    <ul lang="es">{verb.notes.map(note => <li key={note}>{note}</li>)}</ul>
  </details>;
}

export { VerbNotes as FrenchVerbNotes };

/** A compact reference of the forms the learner has just completed. */
export function VerbFormSummary({ verb }: { verb: VerbEntry }) {
  const labels: Record<PracticeVerbForm, string> = { base: 'Base', past: 'Past', participle: verb.language === 'fr' ? 'Participe passé' : 'Participle', infinitive: 'Infinitif', present: 'Présent · je' };
  if (verb.language === 'pt') {
    labels.infinitive = 'Infinitivo';
    labels.present = 'Presente · eu';
    labels.participle = 'Particípio';
  }
  return <dl className="dictionary-forms" aria-label={verb.language === 'pt' ? 'Formas do verbo' : verb.language === 'fr' ? 'Formes du verbe' : 'Verb forms'}>
    {getVerbForms(verb).map(form => <div key={form}>
      <dt>{labels[form]}</dt>
      <dd lang={languageTags[verb.language ?? 'en']}><SpokenText language={verb.language ?? 'en'} text={getFormGuidance(verb, form)!.accepted.join(' / ')} /></dd>
    </div>)}
  </dl>;
}
