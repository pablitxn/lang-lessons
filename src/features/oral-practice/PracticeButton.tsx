import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../ui/Icon';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import './practice-button.css';

async function load() {
  const [{ OralPractice }, { entrelinhas }] = await Promise.all([import('./OralPractice'), import('../../content/entrelinhas-pt')]);
  return { OralPractice, entrelinhas };
}

function Workshop({ userId }: { userId: string | undefined }) {
  const [module, setModule] = useState<Awaited<ReturnType<typeof load>> | 'error'>();
  const [retry, setRetry] = useState(0);
  const sounds = useInterfaceSounds();
  useLayoutEffect(() => sounds?.pause(), [sounds]);
  useEffect(() => {
    let current = true;
    void load().then(result => { if (current) setModule(result); }, () => { if (current) setModule('error'); });
    return () => { current = false; };
  }, [retry]);
  if (!module) return <LoadingStatus>Abrindo exercícios…</LoadingStatus>;
  if (module === 'error') return <div role="alert">Não foi possível carregar os exercícios.
    <button type="button" className="quiet-button" onClick={() => { setModule(undefined); setRetry(retry + 1); }}>Tentar novamente</button>
  </div>;
  return <module.OralPractice course={module.entrelinhas} userId={userId} />;
}

export function PracticeButton({ userId }: { userId?: string | undefined }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return <div className="oral-entry" lang="pt-BR">
    <button type="button" className="oral-launch" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => { ref.current?.showModal(); setOpen(true); }}>
      <Icon name="sounds" size={32} />
      <strong>Entrelinhas</strong><span>Pronúncia avançada</span><Icon name="arrowRight" size={20} />
    </button>
    <dialog className="oral-dialog" ref={ref} aria-labelledby="oral-title"
      onClose={event => { if (!event.currentTarget.open) setOpen(false); }}>
      <header>
        <Icon name="sounds" size={30} /><h2 id="oral-title">Entrelinhas</h2>
        <button type="button" aria-label="Fechar Entrelinhas" onClick={() => ref.current?.close()}><Icon name="close" size={22} /></button>
      </header>
      {open && <Workshop key={userId} userId={userId} />}
    </dialog>
  </div>;
}
