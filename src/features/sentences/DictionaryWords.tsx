import type { ReactNode } from 'react';
import type { LearningLanguage } from '../../contracts';
import { sentenceWords } from './sentence-words';

export interface SelectedWord { text: string; offset: number }
export interface WordSelection {
  dictionaryId: string;
  selectedWord: SelectedWord | null;
  onSelectWord(word: SelectedWord, button: HTMLButtonElement): void;
}

type Props = { text: string } & (WordSelection & { language: LearningLanguage }
  | { language?: LearningLanguage; start: number; onBrowse(word: SelectedWord): void });

/** A glossary expression keeps each word's position in the accepted sentence. */
export function DictionaryWords(props: Props) {
  const parts: ReactNode[] = [];
  let previous = 0;
  for (const { start, text, end } of sentenceWords(props.text)) {
    parts.push(props.text.slice(previous, start));
    if (text.length > 80) parts.push(text);
    else if ('start' in props) {
      const offset = props.start + start;
      parts.push(<button type="button" key={start} className="sentences-glossary-word" data-offset={offset}
        aria-label={props.language === 'pt' ? `Ver ficha de “${text}”` : `Voir la fiche de « ${text} »`} onClick={() => props.onBrowse({ text, offset })}>{text}</button>);
    } else {
      const selected = props.selectedWord?.offset === start;
      parts.push(<button type="button" key={start} className="sentence-dictionary-word"
        aria-label={props.language === 'pt' ? `Procurar “${text}” no dicionário` : props.language === 'fr' ? `Chercher « ${text} » dans le dictionnaire` : `Consultar ${text}`}
        aria-expanded={selected} aria-controls={selected ? props.dictionaryId : undefined}
        onClick={event => props.onSelectWord({ text, offset: start }, event.currentTarget)}>{text}</button>);
    }
    previous = end;
  }
  parts.push(props.text.slice(previous));
  return <>{parts}</>;
}
