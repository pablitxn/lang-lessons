import type { LearningLanguage } from '../../contracts';
import { useDictionarySources } from './dictionary-credits';

export function DictionaryCredits({ language }: { language: LearningLanguage }) {
  const sources = useDictionarySources(language);
  if (!sources.length) return null;
  const title = language === 'fr' ? 'Entradas consultadas' : 'Consulted dictionary entries';
  return <section aria-label={title}>
    <h4>{title}</h4>
    {language === 'fr'
      ? <p>Fragmentos de colaboradores del Wiktionary en inglés bajo licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Se adaptó el formato y se omitieron referencias internas y fragmentos duplicados. Las definiciones y los ejemplos proceden del diccionario.</p>
      : <p>Excerpts by English Wiktionary contributors, under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Formatting adapted; internal references and duplicate excerpts omitted. No definitions or examples generated.</p>}
    <ul className="learning-credit-entries">{sources.map(({ lemma, source }) => <li key={source.url}>
      <a href={source.url} target="_blank" rel="noreferrer" aria-label={source.attribution}>{lemma}</a>
    </li>)}</ul>
  </section>;
}
