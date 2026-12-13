import { useEffect, useId, useRef, useState } from 'react';
import type { LearningLanguage } from '../../contracts';
import { Icon } from '../../ui/Icon';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { LoadingStatus } from '../../ui/LoadingStatus';
import './dialog.css';

async function loadReader(language: LearningLanguage) {
  const [{ Reader }, { library }] = await Promise.all([
    import('./Reader'),
    language === 'fr' ? import('../../content/resources/fr') : import('../../content/resources/en'),
  ]);
  return { Reader, library };
}

function Book({ language, close }: { language: LearningLanguage; close(): void }) {
  const [attempt, setAttempt] = useState(0);
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadReader>> | 'error'>();
  useEffect(() => {
    let active = true;
    void loadReader(language).then(result => { if (active) setBook(result); },
      () => { if (active) setBook('error'); });
    return () => { active = false; };
  }, [language, attempt]);
  if (book && book !== 'error') return <book.Reader library={book.library} />;
  return <div className="resource-loading" lang="es">
    {book === 'error' ? <>
      <p role="alert">No se pudieron cargar los recursos.</p>
      <button className="ll-button" onClick={() => { setBook(undefined); setAttempt(attempt + 1); }}>Reintentar</button>
    </> : <LoadingStatus>Cargando recursos…</LoadingStatus>}
    <button className="ll-button" onClick={close}>Cerrar</button>
  </div>;
}

export function ResourceDialog({ language }: { language: LearningLanguage }) {
  const sounds = useInterfaceSounds();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const title = language === 'fr' ? 'Recursos' : 'Resources';
  return <div className="ll-reference">
    <button type="button" className="ll-button ll-tool-button" aria-haspopup="dialog" aria-controls={id}
      aria-expanded={open} onClick={() => { dialog.current?.showModal(); void sounds?.play('navigate'); setOpen(true); }}>
      <span className="ll-tool-icon"><Icon name="reference" size={26} /></span>
      <span>{title}</span>
    </button>
    <dialog id={id} ref={dialog} className="resource-dialog" aria-label={title}
      onClose={event => { if (!event.currentTarget.open) { void sounds?.play('back'); setOpen(false); } }}>
      {open && <Book key={language} language={language} close={() => dialog.current?.close()} />}
    </dialog>
  </div>;
}
