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
  const text = (en: string, fr: string) => french ? fr : en;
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
  return <section aria-label={text('Progress synchronization', 'Synchronisation des progrès')}>
    <Notice tone="warning" actions={!inactive && <button type="button" className="quiet-button"
      disabled={retrying} onClick={() => void retry()}>{retrying ? text('Saving…', 'Enregistrement…') : text('Retry saving', 'Réessayer')}</button>}>
      {inactive ? text('Sign in to the original account to finish saving this practice.', 'Reconnecte-toi au compte d’origine pour terminer l’enregistrement de cet exercice.')
        : retrying ? text('Saving your practice…', 'Enregistrement de ta progression…')
        : local ? text('Your progress could not be saved on this device. Keep this lesson open and try again.',
          'Impossible d’enregistrer tes progrès sur cet appareil. Garde la leçon ouverte et réessaie.')
        : text('Your progress could not be synced. Please try again.', 'Impossible de synchroniser tes progrès. Réessaie.')}
    </Notice>
  </section>;
}
