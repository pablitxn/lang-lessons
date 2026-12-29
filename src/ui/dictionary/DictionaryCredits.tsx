import type { LearningLanguage } from '../../contracts';
import { useDictionarySources } from './dictionary-credits';

export function DictionaryCredits({ language }: { language: LearningLanguage }) {
  const sources = useDictionarySources(language);
  if (language === 'pt' || !sources.length) return null;
  const title = language === 'fr' ? 'Entrées consultées' : 'Consulted dictionary entries';
  return <section aria-label={title}>
    <h4>{title}</h4>
    {language === 'fr'
      ? <p>Extraits du Wiktionnaire anglophone rédigés par ses contributeurs et publiés sous licence <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. La mise en forme a été adaptée et les renvois internes et les doublons ont été retirés. Les définitions et les exemples proviennent du dictionnaire.</p>
      : <p>Excerpts by English Wiktionary contributors, under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Formatting adapted; internal references and duplicate excerpts omitted. No definitions or examples generated.</p>}
    <ul className="learning-credit-entries">{sources.map(({ lemma, source }) => <li key={source.url}>
      <a href={source.url} target="_blank" rel="noreferrer" aria-label={language === 'fr' ? `${lemma} sur le Wiktionnaire anglophone` : source.attribution}>{lemma}</a>
    </li>)}</ul>
  </section>;
}
