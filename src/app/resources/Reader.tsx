import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { findResources, type Library, type Resource, type Section } from '../../content/resources/library';
import { Icon } from '../../ui/Icon';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { Article } from './Article';
import './reader.css';

interface Visit { id: string; top: number }
type History = { visits: Visit[]; position: number };

const overview = { en: 'Tabla comparativa', fr: 'Tableau comparatif' };

function Index({ library, selected, visit, visible }: {
  library: Library; selected: Resource | undefined; visit(id: string): void; visible: boolean;
}) {
  const { language, sections, readerLanguage } = library;
  const fr = language === 'fr';
  const search = fr ? 'Rechercher dans les ressources' : 'Buscar en los recursos';
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<Section>(selected?.section ?? 'tenses');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const searching = Boolean(query.trim());
  const results = useMemo(() => findResources(library, section, query), [library, section, query]);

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
  return <nav className="resource-index" aria-label={fr ? 'Sommaire des ressources' : 'Índice de recursos'}>
    <div className="resource-search">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6" strokeLinecap="round"/>
      </svg>
      <input ref={input} type="search" aria-label={search} placeholder={fr ? 'Rechercher' : search} value={query}
        onChange={event => { setQuery(event.target.value); list.current?.scrollTo(0, 0); }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && query) { event.preventDefault(); clear(); }
          if (event.key === 'Enter' && results[0]) { event.preventDefault(); visit(results[0].id); }
        }} />
      {query && <button aria-label={fr ? 'Effacer la recherche' : 'Borrar búsqueda'} onClick={clear}><Icon name="close" size={18} /></button>}
    </div>
    {searching ? <p className="resource-count" role="status">{results.length} {fr
      ? results.length > 1 ? 'résultats' : 'résultat'
      : results.length === 1 ? 'resultado' : 'resultados'}</p>
      : <div className="resource-sections">{(Object.keys(sections) as Section[]).map(key =>
        <button key={key} aria-pressed={section === key} onClick={() => { setSection(key); list.current?.scrollTo(0, 0); }}>
          {sections[key]}
        </button>)}</div>}
    <div className="resource-list" ref={list}>
      {!searching && section === 'tenses' && <button className="resource-row resource-overview"
        aria-current={selected ? undefined : 'page'} onClick={() => visit('overview')}>
        <Icon name="learning" size={23} />{overview[language]}
      </button>}
      {!results.length && <div className="resource-empty">
        <p>{fr ? 'Essaie un temps, un verbe ou un mot de l’exemple.' : 'Probá con el nombre de un tiempo, un verbo o una palabra del ejemplo.'}</p>
        <button onClick={clear}>{fr ? 'Voir le sommaire' : 'Ver el índice'}</button>
      </div>}
      {results.map((entry, index) => <div key={entry.id}>
        {!searching && entry.section === 'tenses' && results[index - 1]?.group !== entry.group && <h4>{entry.group}</h4>}
        <button className="resource-row" aria-current={entry === selected ? 'page' : undefined} onClick={() => visit(entry.id)}>
          <span lang={entry.section === 'terms' ? readerLanguage : language}>{entry.title}</span>
          {searching ? <small>{sections[entry.section]}</small> : entry.section === 'verbs' && <small lang="es">{entry.verb.spanishMeanings[0]}</small>}
        </button>
      </div>)}
    </div>
  </nav>;
}

export function Reader({ library }: { library: Library }) {
  const sounds = useInterfaceSounds();
  const { language, sections, readerLanguage, resources, byId } = library;
  const fr = language === 'fr';
  const [history, setHistory] = useState<History>({ visits: [{ id: resources[0]!.id, top: 0 }], position: 0 });
  const [indexOpen, setIndexOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const current = history.visits[history.position]!;
  const entry = byId.get(current.id);
  const pane = useRef<HTMLElement>(null);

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
  function toggleIndex() {
    void sounds?.play(indexOpen ? 'back' : 'select');
    if (!indexOpen) {
      const visits = history.visits.slice();
      visits[history.position] = { ...current, top: pane.current?.scrollTop ?? 0 };
      setHistory({ ...history, visits });
    }
    setIndexOpen(!indexOpen);
  }
  const title = fr ? 'Ressources' : 'Resources';
  const close = fr ? 'Fermer les ressources' : 'Close resources';
  const back = fr ? 'Retour' : 'Atrás';
  const forward = fr ? 'Avancer' : 'Adelante';
  const section = entry?.section ?? 'tenses';
  const siblings = resources.filter(item => item.section === section);
  const position = entry ? siblings.indexOf(entry) : -1;
  const previous = siblings[position - 1];
  const next = siblings[position + 1];

  return <div className="resource-reader" lang={readerLanguage} data-index={indexOpen}>
    <div className="resource-bar">
      <h2 lang={language}><Icon name="reference" size={33} />{title}</h2>
      <button className="resource-toggle" aria-expanded={indexOpen} onClick={toggleIndex}>
        <Icon name="reference" size={24} />{indexOpen ? fr ? 'Lecture' : 'Volver' : fr ? 'Sommaire' : 'Índice'}
      </button>
      <div className="resource-history">
        <button aria-label={back} title={back} disabled={history.position === 0} onClick={() => navigate(undefined, -1)}><Icon name="arrowLeft" size={19} /></button>
        <button aria-label={forward} title={forward} disabled={history.position === history.visits.length - 1} onClick={() => navigate(undefined, 1)}><Icon name="arrowRight" size={19} /></button>
      </div>
      <div className="resource-path">{fr ? 'Français' : 'Inglés'} <span>/</span> {sections[section]}
        {entry?.section === 'tenses' && <> <span>/</span> {entry.group}</>}
      </div>
      <form method="dialog"><button lang={language} aria-label={close} title={close}><Icon name="close" size={21} /></button></form>
    </div>
    <Index library={library} selected={entry} visit={navigate} visible={indexOpen} />
    <article ref={pane} className="resource-page" tabIndex={-1} aria-labelledby="resource-title">
      <div key={current.id} className="resource-body">
        {entry ? <Article library={library} entry={entry} visit={navigate} answer={answers[entry.id]}
          respond={choice => setAnswers({ ...answers, [entry.id]: choice })} /> : <>
          <h2 id="resource-title">{overview[language]}</h2>
          <div className="ll-table-scroll">
            <table>
              <caption lang={language}>{fr ? 'Les temps en français' : 'English tense reference'}</caption>
              <thead><tr><th scope="col">{fr ? 'Temps' : 'Tiempo'}</th><th scope="col">{fr ? 'Formation et emploi' : 'Estructura y uso'}</th></tr></thead>
              <tbody>{siblings.map(row => row.section === 'tenses' && <tr key={row.id}>
                <th scope="row"><button lang={language} onClick={() => navigate(row.id)}>{row.title}</button></th>
                <td lang={language === 'en' ? 'en' : 'es'}>{row.guidance}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
        <nav className="resource-pager" aria-label={fr ? 'Parcourir la section' : 'Recorrer la sección'}>
          {previous && <button onClick={() => navigate(previous.id)}><Icon name="arrowLeft" size={18} />
            <span><small>{fr ? 'Précédent' : 'Anterior'}</small><span lang={section === 'terms' ? readerLanguage : language}>{previous.title}</span></span></button>}
          {next && <button onClick={() => navigate(next.id)}><span><small>{fr ? 'Suivant' : 'Siguiente'}</small><span lang={section === 'terms' ? readerLanguage : language}>{next.title}</span></span>
            <Icon name="arrowRight" size={18} /></button>}
        </nav>
      </div>
    </article>
  </div>;
}
