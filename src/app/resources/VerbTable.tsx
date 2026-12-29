import { useLayoutEffect, useRef, useState } from 'react';
import { languageTags } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { findResources, type Library } from '../../content/resources/library';
import { filters, levelLabels, LevelRetry, VerbLevelBadge, type LoadedLevels } from '../../features/verbs/VerbLevels';
import type { VerbFilter } from '../../foundation/verb-levels';
import { Icon } from '../../ui/Icon';
import { ListenButton, SpokenText } from '../../ui/ReadAloud';
import './verb-table.css';

const choices = ['all', ...filters] as const;

export function VerbTable({ library, levels, back, visit }: {
  library: Library; levels: LoadedLevels; back(): void; visit(id: string): void;
}) {
  const { language } = library;
  const { snapshot, store } = levels;
  const label = copyFor(language);
  const labels = levelLabels[language];
  const [filter, setFilter] = useState<VerbFilter | 'all'>('all');
  const [query, setQuery] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const verbs = findResources(library, 'verbs', query).filter(item => item.section === 'verbs');
  const counts = { all: verbs.length, learn: 0, review: 0, known: 0, unrated: 0 };
  const levelOf = (id: string) => snapshot.ratings.get(id)?.level ?? 'unrated';
  for (const verb of verbs) counts[levelOf(verb.id)]++;
  const rows = filter === 'all' ? verbs : verbs.filter(item => levelOf(item.id) === filter);

  useLayoutEffect(() => { title.current?.focus(); }, []);
  useLayoutEffect(() => { scroll.current?.scrollTo(0, 0); }, [filter, query]);

  return <section className="verb-table-view" lang={languageTags[language]} aria-labelledby="verb-table-title"
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
      event.preventDefault();
      if (query && event.target instanceof HTMLInputElement) setQuery('');
      else back();
    }}>
    <header className="verb-table-heading">
      <button className="verb-table-back" type="button" onClick={back}
        aria-label={label('Back to resources', 'Retour aux ressources', 'Voltar aos recursos')}>
        <Icon name="arrowLeft" size={20} />
      </button>
      <h2 id="verb-table-title" ref={title} tabIndex={-1}>{label('My verbs', 'Mes verbes', 'Meus verbos')}</h2>
      <label className="verb-table-search">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6" strokeLinecap="round"/>
        </svg>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          aria-label={label('Find a verb', 'Rechercher un verbe', 'Buscar um verbo')} placeholder={label('Search', 'Chercher', 'Buscar')} />
      </label>
      <form method="dialog"><button aria-label={label('Close resources', 'Fermer les ressources', 'Fechar recursos')}>
        <Icon name="close" size={21} />
      </button></form>
    </header>
    {snapshot.readFailed ? <LevelRetry language={language} retry={store.refresh} /> : <>
      <div className="verb-table-filters" role="group" aria-label={label('Filter by level', 'Filtrer par niveau', 'Filtrar por nível')}>
        {choices.map(level => <button key={level} data-filter={level} data-level={level} type="button"
          aria-pressed={level === filter} onClick={() => setFilter(level)}>
          {level !== 'all' && <span className="verb-level-dot" aria-hidden="true" />}
          {level === 'all' ? label('All', 'Tous', 'Todos') : labels[level]}
          <span className="verb-table-count">{counts[level]}</span>
        </button>)}
      </div>
      <div className="verb-table-scroll" ref={scroll}>
        <table aria-labelledby="verb-table-title">
          <thead><tr>
            <th scope="col">{label('Verb', 'Verbe', 'Verbo')}</th>
            <th scope="col" className="verb-table-meaning">{label('Spanish', 'Espagnol', 'Espanhol')}</th>
            <th scope="col" className="verb-table-form">{label('Past', 'Présent (je)', 'Presente (eu)')}</th>
            <th scope="col" className="verb-table-form">{label('Past participle', 'Participe passé', 'Particípio')}</th>
            <th scope="col">{labels.title}</th>
          </tr></thead>
          <tbody>{rows.map(({ id, title, verb }) => {
            const meaning = verb.spanishMeanings.join(' · ');
            const form = 'lemma' in verb ? verb.forms.present : verb.forms.past;
            return <tr key={id} data-verb={id}>
              <th scope="row">
                <div className="resource-lemma">
                  <button type="button" className="verb-table-lemma" onClick={() => visit(id)}>{title}</button>
                  <ListenButton language={language} text={title} />
                </div>
                <span className="verb-table-translation" lang="es">{meaning}</span>
              </th>
              <td className="verb-table-meaning" lang="es">{meaning}</td>
              <td className="verb-table-form"><SpokenText language={language} text={form.accepted.join(' / ')} /></td>
              <td className="verb-table-form"><SpokenText language={language} text={verb.forms.participle.accepted.join(' / ')} /></td>
              <td><VerbLevelBadge language={language} levels={levels} verbId={id} lemma={title} /></td>
            </tr>;
          })}</tbody>
        </table>
        {!rows.length && <p role="status">{query.trim()
          ? label('No matching verbs.', 'Aucun verbe trouvé.', 'Nenhum verbo encontrado.')
          : label('No verbs at this level.', 'Aucun verbe à ce niveau.', 'Nenhum verbo neste nível.')}</p>}
      </div>
    </>}
  </section>;
}
