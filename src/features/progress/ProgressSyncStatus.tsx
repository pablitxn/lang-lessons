import { useState, useSyncExternalStore } from 'react';
import type { LearningLanguage } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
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
export function ProgressSyncStatus({ queue, usage, language }: { queue: Queue; usage: Queue; language?: LearningLanguage }) {
  const progress = useQueueIssue(queue);
  const activity = useQueueIssue(usage);
  const [retrying, setRetrying] = useState(false);
  const text = copyFor(language);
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
  return <section aria-label={text('Progress synchronization', 'Synchronisation des progrès', 'Sincronização do progresso')}>
    <Notice tone="warning" actions={!inactive && <button type="button" className="quiet-button"
      disabled={retrying} onClick={() => void retry()}>{retrying ? text('Saving…', 'Enregistrement…', 'Salvando…') : text('Retry saving', 'Réessayer', 'Tentar salvar novamente')}</button>}>
      {inactive ? text('Sign in to the original account to finish saving this practice.', 'Reconnecte-toi au compte d’origine pour terminer l’enregistrement de cet exercice.', 'Entre na conta original para terminar de salvar esta prática.')
        : retrying ? text('Saving your practice…', 'Enregistrement de ta progression…', 'Salvando sua prática…')
        : local ? text('Your progress could not be saved on this device. Keep this lesson open and try again.',
          'Impossible d’enregistrer tes progrès sur cet appareil. Garde la leçon ouverte et réessaie.', 'Não foi possível salvar neste dispositivo. Mantenha a lição aberta e tente novamente.')
        : text('Your progress could not be synced. Please try again.', 'Impossible de synchroniser tes progrès. Réessaie.', 'Não foi possível sincronizar seu progresso. Tente novamente.')}
    </Notice>
  </section>;
}
