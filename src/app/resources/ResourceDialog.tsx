import { useEffect, useId, useRef, useState } from 'react';
import { copyFor } from '../../ui/course-copy';
import type { VerbFilter } from '../../foundation/verb-levels';
import { languageTags, type LearningLanguage } from '../../contracts';
import { Icon } from '../../ui/Icon';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { networkHints } from '../lesson-assets';
import './dialog.css';

async function loadReader(language: LearningLanguage) {
  const [{ Reader }, { library }] = await Promise.all([
    import('./Reader'),
    language === 'pt' ? import('../../content/resources/pt')
      : language === 'fr' ? import('../../content/resources/fr') : import('../../content/resources/en'),
  ]);
  return { Reader, library };
}

// Share the pending stylesheet and module downloads across focus, press and open.
const readers = new Map<LearningLanguage, ReturnType<typeof loadReader>>();
function getReader(language: LearningLanguage) {
  const cached = readers.get(language);
  if (cached) return cached;
  const request = loadReader(language);
  readers.set(language, request);
  void request.catch(() => readers.delete(language));
  return request;
}

function Book({ language, filter, close }: { language: LearningLanguage; filter: VerbFilter | undefined; close(): void }) {
  const [attempt, setAttempt] = useState(0);
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadReader>> | 'error'>();
  useEffect(() => {
    let active = true;
    void getReader(language).then(result => { if (active) setBook(result); },
      () => { if (active) setBook('error'); });
    return () => { active = false; };
  }, [language, attempt]);
  if (book && book !== 'error') return <book.Reader library={book.library} initialFilter={filter} />;
  const label = copyFor(language);
  return <div className="resource-loading" lang={language === 'en' ? 'es' : languageTags[language]}>
    {book === 'error' ? <>
      <p role="alert">{label('No se pudieron cargar los recursos.', 'Impossible de charger les ressources.', 'Não foi possível carregar os recursos.')}</p>
      <button className="ll-button" onClick={() => { setBook(undefined); setAttempt(attempt + 1); }}>{label('Reintentar', 'Réessayer', 'Tentar novamente')}</button>
    </> : <LoadingStatus>{label('Cargando recursos…', 'Chargement des ressources…', 'Carregando recursos…')}</LoadingStatus>}
    <button className="ll-button" onClick={close}>{label('Cerrar', 'Fermer', 'Fechar')}</button>
  </div>;
}

export function ResourceDialog({ language, filter, onClose }: {
  language: LearningLanguage; filter: VerbFilter | undefined; onClose(): void;
}) {
  const sounds = useInterfaceSounds();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const title = copyFor(language)('Resources', 'Ressources', 'Recursos');
  useEffect(() => {
    if (filter && !dialog.current?.open) {
      dialog.current?.showModal();
      setOpen(true);
      void sounds?.play('navigate');
    }
  }, [filter, sounds]);
  function prepare() {
    if (!networkHints()?.saveData) void getReader(language);
  }
  return <div className="ll-reference">
    <button type="button" className="ll-button ll-tool-button" aria-haspopup="dialog" aria-controls={id}
      onPointerDown={prepare} onFocus={prepare}
      aria-expanded={open} onClick={() => { dialog.current?.showModal(); void sounds?.play('navigate'); setOpen(true); }}>
      <span className="ll-tool-icon"><Icon name="reference" size={26} /></span>
      <span>{title}</span>
    </button>
    <dialog id={id} ref={dialog} className="resource-dialog" aria-label={title}
      onClose={event => { if (!event.currentTarget.open) { void sounds?.play('back'); setOpen(false); onClose(); } }}>
      {open && <Book key={language} language={language} filter={filter} close={() => dialog.current?.close()} />}
    </dialog>
  </div>;
}
