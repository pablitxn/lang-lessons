import { copyFor } from '../../ui/course-copy';
import type { DictionaryEntry, ExerciseIdentity, VerbEntry, VerbMode } from '../../contracts';
import { Icon } from '../../ui/Icon';
import { VerbDictionaryEntry } from './VerbDictionaryEntry';
import { VerbNotes } from './VerbFormSummary';
import { VerbSentencePractice } from './VerbSentencePractice';
import './picture-dictionary.css';

export interface VerbCompletionCardProps {
  identity: ExerciseIdentity;
  verb: VerbEntry;
  entry: DictionaryEntry | null;
  mode: VerbMode;
  onNext: () => void;
}

/** Shared completion presentation for both verb modes, mounted only after written acceptance. */
export function VerbCompletionCard({ identity, verb, entry, mode, onNext }: VerbCompletionCardProps) {
  const text = copyFor(verb.language);
  return <section className="picture-dictionary verb-completion" aria-label={mode === 'verb-image'
    ? text('Completed picture dictionary', 'Dictionnaire de l’image', 'Dicionário da imagem concluída') : text('Completed verb dictionary', 'Dictionnaire du verbe', 'Dicionário do verbo concluído')}>
    <VerbDictionaryEntry entry={entry} verb={verb} />
    {'lemma' in verb && <VerbNotes key={identity.exerciseId} verb={verb} />}
    <VerbSentencePractice identity={identity} verb={verb} />
    <footer className="dictionary-footer">
      <button type="button" className="ll-button dictionary-next" onClick={onNext}>{mode === 'verb-image' ? text('Next picture', 'Image suivante', 'Próxima imagem') : text('Next verb', 'Verbe suivant', 'Próximo verbo')}
        <Icon name="arrowRight" size={18} />
      </button>
    </footer>
  </section>;
}
