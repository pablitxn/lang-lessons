import { useState, useSyncExternalStore } from 'react';
import { Notice } from '../../ui/Notice';
import type { ProgressQueueStatus } from './queued-progress-sink';

type Queue = {
  getSnapshot(): ProgressQueueStatus;
  subscribe(listener: () => void): () => void;
  flush(): Promise<unknown>;
};

// Pending counts change several times per keystroke. Only failures and
// identity changes affect the recovery controls.
function useQueueIssue(queue: Queue) {
  function read() {
    const { phase, error } = queue.getSnapshot();
    return phase === 'inactive' ? 'inactive' : phase === 'error' ? error ?? 'unknown' : null;
  }
  return useSyncExternalStore(queue.subscribe, read, read);
}

/** One recovery action even if both the activity and assessment requests failed. */
export function ProgressSyncStatus({ queue, usage, french }: { queue: Queue; usage: Queue; french: boolean }) {
  const progress = useQueueIssue(queue);
  const activity = useQueueIssue(usage);
  const [retrying, setRetrying] = useState(false);
  const text = (en: string, es: string) => french ? es : en;
  if (!progress && !activity && !retrying) return null;
  const inactive = progress === 'inactive' || activity === 'inactive';
  const local = progress === 'local-write' || activity === 'local-write';

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    const failed = [queue, usage].filter(item => item.getSnapshot().phase === 'error');
    try { await Promise.allSettled(failed.map(async item => item.flush())); }
    finally { setRetrying(false); }
  }
  return <section aria-label={text('Progress synchronization', 'Sincronización del progreso')}>
    <Notice tone="warning" actions={!inactive && <button type="button" className="quiet-button"
      disabled={retrying} onClick={() => void retry()}>{retrying ? text('Saving…', 'Guardando…') : text('Retry saving', 'Volver a guardar')}</button>}>
      {inactive ? text('Sign in to the original account to finish saving this practice.', 'Iniciá sesión con la cuenta original para terminar de guardar la práctica.')
        : retrying ? text('Saving your practice…', 'Guardando tu práctica…')
        : local ? text('Your progress could not be saved on this device. Keep this lesson open and try again.',
          'No se pudo guardar el progreso en este dispositivo. Mantené la clase abierta y volvé a intentarlo.')
        : text('Your progress could not be synced. Please try again.', 'No se pudo sincronizar tu progreso. Volvé a intentarlo.')}
    </Notice>
  </section>;
}
