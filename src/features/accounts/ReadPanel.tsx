import { useEffect, useState, type ReactNode } from 'react';
import type { ReadResult } from './access';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { Notice } from '../../ui/Notice';
import './accounts.css';

/** Callers key this panel by actor, grants and resource to discard prior data. */
export function ReadPanel<T>({ load, children }: { load: (signal: AbortSignal) => Promise<ReadResult<T>>; children: (value: T) => ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ loader: typeof load; result: ReadResult<T> | 'error' } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    void Promise.resolve().then(() => load(controller.signal)).then(result => {
      if (!controller.signal.aborted) setState({ loader: load, result });
    }, () => { if (!controller.signal.aborted) setState({ loader: load, result: 'error' }); });
    return () => controller.abort();
  }, [load, attempt]);
  const result = state?.loader === load ? state.result : null;
  if (!result) return <LoadingStatus>Loading…</LoadingStatus>;
  if (result === 'error') return <Notice tone="error" actions={
    <button type="button" onClick={() => { setState(null); setAttempt(value => value + 1); }}>Try again</button>
  }>Could not load this view.</Notice>;
  if (result.status === 'denied') return <Notice tone="error">Access denied. Your permissions may have changed.</Notice>;
  return <>{children(result.value)}</>;
}
