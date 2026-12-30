import { useEffect, useLayoutEffect, useState } from 'react';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';

async function load() {
  const [{ OralPractice }, { entrelinhas }] = await Promise.all([import('./OralPractice'), import('../../content/entrelinhas-pt')]);
  return { OralPractice, entrelinhas };
}

export function Entrelinhas({ userId }: { userId: string | undefined }) {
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
