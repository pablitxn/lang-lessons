import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { languageTags } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { findResources, type Library, type Resource, type Section } from '../../content/resources/library';
import { filters, levelLabels, useVerbLevels } from '../../features/verbs/VerbLevels';
import type { VerbFilter } from '../../foundation/verb-levels';
import { levelCounts, type LevelsSnapshot } from '../../platform/verb-levels';
import { Icon } from '../../ui/Icon';
import { useStopReading } from '../../ui/ReadAloud';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { Article } from './Article';
import { VerbTable } from './VerbTable';
import './reader.css';

interface Visit { id: string; top: number }
type History = { visits: Visit[]; position: number };

const overview = { en: 'Tabla comparativa', fr: 'Tableau comparatif', pt: 'Tabela comparativa' };

type Filter = VerbFilter | 'all';
function matches(snapshot: LevelsSnapshot | undefined, id: string, filter: Filter) {
  return filter === 'all' || (snapshot?.ratings.get(id)?.level ?? 'unrated') === filter;
}

function Index({ library, selected, visit, visible, snapshot, filter, setFilter, showTable }: {
  showTable(button: HTMLButtonElement): void;
  snapshot: LevelsSnapshot | undefined; filter: Filter; setFilter(filter: Filter): void;
  library: Library; selected: Resource | undefined; visit(id: string): void; visible: boolean;
}) {
  const { language, sections, readerLanguage } = library;
  const label = copyFor(language);
  const search = label('Buscar en los recursos', 'Rechercher dans les ressources', 'Buscar nos recursos');
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<Section>(selected?.section ?? 'tenses');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const searching = Boolean(query.trim());
  const labels = levelLabels[language];
  const counts = snapshot?.totals ? levelCounts(snapshot, language) : null;
  const filtering = !searching && section === 'verbs' && filter !== 'all';
  const results = useMemo(() => {
    const found = findResources(library, section, query);
    return filtering ? found.filter(item => matches(snapshot, item.id, filter)) : found;
  }, [library, section, query, filtering, snapshot, filter]);

  useLayoutEffect(() => {
    if (!searching) setSection(selected?.section ?? 'tenses');
  }, [selected, searching]);
  useLayoutEffect(() => {
    if (!searching) list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [section, selected, visible, searching]);
  function clear() {
    setQuery('');
    input.current?.focus();
  }
  return <nav className="resource-index" aria-label={label('Índice de recursos', 'Sommaire des ressources', 'Índice de recursos')}>
    <div className="resource-search">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6" strokeLinecap="round"/>
      </svg>
      <input ref={input} type="search" aria-label={search} placeholder={label(search, 'Rechercher', 'Buscar')} value={query}
        onChange={event => { setQuery(event.target.value); setFilter('all'); list.current?.scrollTo(0, 0); }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && query) { event.preventDefault(); clear(); }
          if (event.key === 'Enter' && results[0]) { event.preventDefault(); visit(results[0].id); }
        }} />
      {query && <button aria-label={label('Borrar búsqueda', 'Effacer la recherche', 'Limpar busca')} onClick={clear}><Icon name="close" size={18} /></button>}
    </div>
    {searching ? <p className="resource-count" role="status">{results.length} {language === 'fr'
      ? results.length > 1 ? 'résultats' : 'résultat'
      : results.length === 1 ? 'resultado' : 'resultados'}</p>
      : <div className="resource-sections">{(Object.keys(sections) as Section[]).map(key =>
        <button key={key} aria-pressed={section === key} onClick={() => { setSection(key); list.current?.scrollTo(0, 0); }}>
          {sections[key]}
        </button>)}</div>}
    {filtering && counts && <select className="resource-level-filter" lang={languageTags[language]}
      aria-label={label('Filter by level', 'Filtrer par niveau', 'Filtrar por nível')} value={filter}
      onChange={event => { setFilter(event.target.value as Filter); list.current?.scrollTo(0, 0); }}>
      <option value="all">{labels.all} ({snapshot?.totals?.[language]})</option>
      {filters.map(level => <option key={level} value={level}>{labels[level]} ({counts[level]})</option>)}
    </select>}
    <div className="resource-list" ref={list}>
      {!searching && section === 'tenses' && <button className="resource-row resource-overview"
        aria-current={selected ? undefined : 'page'} onClick={() => visit('overview')}>
        <Icon name="learning" size={23} />{overview[language]}
      </button>}
      {!results.length && filtering && <div className="resource-empty">
        <p>{label('No verbs at this level.', 'Aucun verbe à ce niveau.', 'Nenhum verbo neste nível.')}</p>
        <button onClick={() => setFilter('all')}>{labels.all}</button>
      </div>}
      {!results.length && !filtering && <div className="resource-empty">
        <p>{label('Probá con el nombre de un tiempo, un verbo o una palabra del ejemplo.', 'Essaie un temps, un verbe ou un mot de l’exemple.', 'Tente buscar um tempo verbal, um verbo ou uma palavra do exemplo.')}</p>
        <button onClick={clear}>{label('Ver el índice', 'Voir le sommaire', 'Ver índice')}</button>
      </div>}
      {results.map((entry, index) => {
        const level = snapshot?.ratings.get(entry.id)?.level;
        return <div key={entry.id}>
          {!searching && entry.section === 'tenses' && results[index - 1]?.group !== entry.group && <h4>{entry.group}</h4>}
          <button className="resource-row" aria-current={entry === selected ? 'page' : undefined} onClick={() => visit(entry.id)}>
            {level && <span className="verb-level-dot" data-level={level} role="img" aria-label={labels[level]} title={labels[level]} />}
            <span lang={entry.section === 'terms' ? readerLanguage : languageTags[language]}>{entry.title}</span>
            {searching ? <small>{sections[entry.section]}</small> : entry.section === 'verbs' && <small lang="es">{entry.verb.spanishMeanings[0]}</small>}
          </button>
        </div>;
      })}
      {!searching && section === 'verbs' && snapshot && <button type="button" className="verb-table-link"
        onClick={event => showTable(event.currentTarget)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="4" width="18" height="16" rx="3" /><path d="M3 9h18M3 14.5h18M10 9v11" />
        </svg>
        {label('Tabla de verbos', 'Tableau des verbes', 'Tabela de verbos')}
      </button>}
    </div>
  </nav>;
}

export function Reader({ library, initialFilter }: { library: Library; initialFilter: VerbFilter | undefined }) {
  const sounds = useInterfaceSounds();
  const { language, sections, readerLanguage, resources, byId } = library;
  const label = copyFor(language);
  const levels = useVerbLevels();
  const snapshot = levels?.snapshot;
  const [tableOpen, setTableOpen] = useState(false);
  const tableTrigger = useRef<HTMLButtonElement>(null);
  const [filter, setFilter] = useState<Filter>(initialFilter ?? 'all');
  const [history, setHistory] = useState<History>(() => {
    const first = initialFilter && resources.find(item => item.section === 'verbs' && matches(snapshot, item.id, initialFilter));
    return { visits: [{ id: (first ?? resources[0]!).id, top: 0 }], position: 0 };
  });
  const [indexOpen, setIndexOpen] = useState(() => Boolean(initialFilter) && window.matchMedia('(max-width: 740px)').matches);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const current = history.visits[history.position]!;
  const entry = byId.get(current.id);
  const pane = useRef<HTMLElement>(null);
  const stopReading = useStopReading();
  useLayoutEffect(() => { stopReading?.(); }, [stopReading, indexOpen, tableOpen]);

  // The reader owns its history. It never touches the application's lesson URL.
  function navigate(id?: string, offset = 0) {
    if (id !== current.id) {
      void sounds?.play(offset < 0 ? 'back' : 'navigate');
      const visits = history.visits.slice();
      if (!indexOpen) visits[history.position] = { ...current, top: pane.current?.scrollTop ?? 0 };
      if (id) {
        visits.splice(history.position + 1, Infinity, { id, top: 0 });
        setHistory({ visits, position: history.position + 1 });
      } else setHistory({ visits, position: history.position + offset });
    }
    setIndexOpen(false);
  }
  useLayoutEffect(() => {
    if (indexOpen) return;
    pane.current?.focus({ preventScroll: true });
    pane.current?.scrollTo(0, current.top);
  }, [current, indexOpen]);
  useLayoutEffect(() => {
    if (!tableOpen && tableTrigger.current) {
      tableTrigger.current.focus({ preventScroll: true });
      tableTrigger.current = null;
    }
  }, [tableOpen]);
  function visitVerb(id: string) {
    tableTrigger.current = null;
    setTableOpen(false);
    setFilter('all');
    navigate(id);
    if (id === current.id) {
      const visits = history.visits.slice();
      visits[history.position] = { id, top: 0 };
      setHistory({ ...history, visits });
    }
  }
  function toggleIndex() {
    void sounds?.play(indexOpen ? 'back' : 'select');
    if (!indexOpen) {
      const visits = history.visits.slice();
      visits[history.position] = { ...current, top: pane.current?.scrollTop ?? 0 };
      setHistory({ ...history, visits });
    }
    setIndexOpen(!indexOpen);
  }
  const title = label('Resources', 'Ressources', 'Recursos');
  const close = label('Close resources', 'Fermer les ressources', 'Fechar recursos');
  const back = label('Atrás', 'Retour', 'Voltar');
  const forward = label('Adelante', 'Avancer', 'Avançar');
  const section = entry?.section ?? 'tenses';
  // Keep the open article readable when its new level removes it from the index.
  const siblings = resources.filter(item => item.section === section
    && (section !== 'verbs' || item === entry || matches(snapshot, item.id, filter)));
  const position = entry ? siblings.indexOf(entry) : -1;
  const previous = siblings[position - 1];
  const next = siblings[position + 1];

  return <div className="resource-reader" lang={readerLanguage} data-index={indexOpen} data-table={tableOpen}>
    <div className="resource-bar">
      <h2 lang={languageTags[language]}><Icon name="reference" size={33} />{title}</h2>
      <button className="resource-toggle" aria-expanded={indexOpen} onClick={toggleIndex}>
        <Icon name="reference" size={24} />{indexOpen ? label('Volver', 'Lecture', 'Leitura') : label('Índice', 'Sommaire', 'Índice')}
      </button>
      <div className="resource-history">
        <button aria-label={back} title={back} disabled={history.position === 0} onClick={() => navigate(undefined, -1)}><Icon name="arrowLeft" size={19} /></button>
        <button aria-label={forward} title={forward} disabled={history.position === history.visits.length - 1} onClick={() => navigate(undefined, 1)}><Icon name="arrowRight" size={19} /></button>
      </div>
      <div className="resource-path">{label('Inglés', 'Français', 'Português do Brasil')} <span>/</span> {sections[section]}
        {entry?.section === 'tenses' && <> <span>/</span> {entry.group}</>}
      </div>
      <form method="dialog"><button lang={languageTags[language]} aria-label={close} title={close}><Icon name="close" size={21} /></button></form>
    </div>
    <Index library={library} selected={entry} visit={navigate} visible={indexOpen} snapshot={snapshot} filter={filter} setFilter={setFilter}
      showTable={button => { tableTrigger.current = button; setTableOpen(true); void sounds?.play('navigate'); }} />
    <article ref={pane} className="resource-page" tabIndex={-1} aria-labelledby="resource-title">
      <div key={current.id} className="resource-body">
        {entry ? <Article library={library} levels={levels} entry={entry} visit={navigate} answer={answers[entry.id]}
          respond={choice => setAnswers({ ...answers, [entry.id]: choice })} /> : <>
          <h2 id="resource-title">{overview[language]}</h2>
          <div className="ll-table-scroll">
            <table>
              <caption lang={languageTags[language]}>{label('English tense reference', 'Les temps en français', 'Tempos verbais em português')}</caption>
              <thead><tr><th scope="col">{label('Tiempo', 'Temps', 'Tempo')}</th><th scope="col">{label('Estructura y uso', 'Formation et emploi', 'Formação e uso')}</th></tr></thead>
              <tbody>{siblings.map(row => row.section === 'tenses' && <tr key={row.id}>
                <th scope="row"><button lang={languageTags[language]} onClick={() => navigate(row.id)}>{row.title}</button></th>
                <td lang={language === 'en' ? 'en' : 'es'}>{row.guidance}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
        <nav className="resource-pager" aria-label={label('Recorrer la sección', 'Parcourir la section', 'Navegar pela seção')}>
          {previous && <button onClick={() => navigate(previous.id)}><Icon name="arrowLeft" size={18} />
            <span><small>{label('Anterior', 'Précédent', 'Anterior')}</small><span lang={section === 'terms' ? readerLanguage : languageTags[language]}>{previous.title}</span></span></button>}
          {next && <button onClick={() => navigate(next.id)}><span><small>{label('Siguiente', 'Suivant', 'Próximo')}</small><span lang={section === 'terms' ? readerLanguage : languageTags[language]}>{next.title}</span></span>
            <Icon name="arrowRight" size={18} /></button>}
        </nav>
      </div>
    </article>
    {tableOpen && levels && <VerbTable library={library} levels={levels} visit={visitVerb}
      back={() => { setTableOpen(false); void sounds?.play('back'); }} />}
  </div>;
}
