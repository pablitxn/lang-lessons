import type { DictionaryEntry, VerbEntry } from '../../contracts';
import { DictionaryEntryCard } from '../../ui/dictionary/DictionaryEntryCard';
import { VerbFormSummary } from './VerbFormSummary';

export function VerbDictionaryEntry({ entry, verb }: { entry: DictionaryEntry | null; verb: VerbEntry }) {
  return <DictionaryEntryCard entry={entry} language={verb.language ?? 'en'} definitionLanguage={verb.language === 'fr' ? 'es' : verb.language ?? 'en'}
    lemma={entry?.lemma ?? ('lemma' in verb ? verb.lemma : verb.forms.base.accepted[0] ?? verb.id)}
    meaning={verb.spanishMeanings.join(' · ')} forms={<VerbFormSummary verb={verb} />} title={verb.language === 'pt' ? 'Para lembrar' : verb.language === 'fr' ? 'À retenir' : 'Para recordar'} />;
}
