import { Notice } from '../ui/Notice';
import { useSyncExternalStore } from 'react';
import { loadSentences } from '../content/load-sentences';
import { loadVerbPractice } from '../features/verbs/load-practice';
import { createRealtimeVoiceAdapter } from '../voice/realtime';
import { DEFAULT_SETTINGS, type LearningLanguage, type LessonMode, type PracticeEvent } from '../contracts';
import { createIndexedDbWrittenSnapshotStore, type WrittenSnapshotStore } from '../features/progress/written-snapshot-store';
import type { WrittenPracticeBinding, WrittenPracticePort, WrittenPracticeSnapshot } from '../features/progress/written-snapshot';

/** Local draft persistence is separate from server progress and never sends text. */
export async function createBrowserWrittenPractice(options: { userId: string; sessionId: string; mode: LessonMode; language?: LearningLanguage; isCurrent(): boolean }, store: WrittenSnapshotStore = createIndexedDbWrittenSnapshotStore()) {
  const scope = { userId: options.userId, sessionId: options.sessionId };
  let initial: WrittenPracticeSnapshot | null;
  try {
    initial = await store.load(scope, options.mode);
    // The snapshot store checks every saved role-play branch against the authored choices.
    if (initial && options.mode !== 'situations') {
      // Use the producer's own curriculum/progression validator before resume can succeed.
      // This detached session has no progress sink and never connects its voice adapter.
      const common = { language: options.language ?? 'en', voice: createRealtimeVoiceAdapter(), sessionId: scope.sessionId, writtenPracticeUserId: scope.userId, onComplete: () => {} };
      const validator = options.mode === 'sentence' ? (await import('../features/sentences/practice-session')).createSentenceSession({
        ...common, sentences: await loadSentences(common.language), difficulty: DEFAULT_SETTINGS.difficulty,
      }) : (await import('../features/verbs/practice-session')).createVerbSession({
        ...common, mode: options.mode, practice: await loadVerbPractice(common.language, options.mode),
      });
      try { if (!validator.restoreWrittenPractice(initial)) throw new Error('Saved written practice is incompatible.'); }
      finally { validator.dispose(); }
    }
  } catch (error) { await store.close(); throw error; }
  let active = true; let rejected = false; let port: WrittenPracticePort | null = null;
  let latest: WrittenPracticeSnapshot | null = initial;
  let lastQueued = JSON.stringify(initial);
  let writes: Promise<void> = Promise.resolve(); let state: 'saved' | 'saving' | 'failed' | 'invalid' = 'saved';
  const listeners = new Set<() => void>();
  const publish = (next: typeof state) => {
    if (state === next) return;
    state = next;
    for (const listener of listeners) listener();
  };
  function save(snapshot: WrittenPracticeSnapshot) {
    if (!active || rejected || !options.isCurrent()) return;
    if (snapshot.identity.sessionId !== scope.sessionId || snapshot.userId !== scope.userId || snapshot.kind !== options.mode) { rejected = true; publish('invalid'); return; }
    // Focus, voice and progress updates can republish the same draft while its
    // IndexedDB transaction is pending. Only the tail can be skipped (A → B → A).
    const encoded = JSON.stringify(snapshot);
    if (state !== 'failed' && encoded === lastQueued) return;
    const captured = structuredClone(snapshot);
    latest = captured;
    lastQueued = encoded;
    const work = writes.catch(() => {}).then(() => store.save(scope, captured));
    writes = work;
    publish('saving');
    void work.then(() => { if (writes === work) publish('saved'); }, () => { if (writes === work) publish('failed'); });
  }
  const binding: WrittenPracticeBinding = {
    userId: scope.userId, ...(initial ? { initialSnapshot: initial } : {}),
    register(next) { port = next; const snapshot = next.snapshotWrittenPractice(); if (snapshot) save(snapshot); return () => { if (port === next) port = null; }; },
    onSnapshot: save, onRestoreRejected() { rejected = true; publish('invalid'); },
  };
  // Recovered written refs must stay unchanged. New oral submissions get a fresh
  // local progress identity; already-journaled rows bypass this mapper entirely.
  const oralIdentities = new Map<string, string>();
  function mapNewEvents(events: readonly PracticeEvent[]): readonly PracticeEvent[] {
    if (!initial) return events;
    return events.map(event => {
      if (event.ref.obligation.startsWith('spelling:') || event.ref.obligation.startsWith('written:')) return event;
      const key = JSON.stringify([event.ref.exerciseId, event.ref.generation]);
      let exerciseId = oralIdentities.get(key); if (!exerciseId) { exerciseId = crypto.randomUUID(); oralIdentities.set(key, exerciseId); }
      return { ...event, ref: { ...event.ref, exerciseId } };
    });
  }
  const status = {
    getSnapshot: () => state === 'saving' || state === 'saved' ? 'ok' : state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  async function flush() {
    if (rejected) throw new Error('Saved written practice could not be restored.');
    const current = port?.snapshotWrittenPractice() ?? latest;
    if (current) save(current);
    await writes;
  }
  return {
    binding, mapNewEvents, canWrite: () => !rejected, flush,
    status: <WrittenStorageStatus status={status} french={options.language === 'fr'} retry={flush} />,
    dispose() { active = false; port = null; void writes.catch(() => {}).then(() => store.close()); },
  };
}
function WrittenStorageStatus({ status, french, retry }: { french: boolean; retry: () => Promise<void>; status: { getSnapshot(): string; subscribe(listener: () => void): () => void } }) {
  const state = useSyncExternalStore(status.subscribe, status.getSnapshot);
  return state === 'invalid' ? <Notice tone="error">{french ? 'Impossible de rouvrir l’exercice écrit. Ton brouillon est conservé.'
    : 'Saved written practice could not be restored. Your saved draft has not been replaced.'}</Notice>
    : state === 'failed' ? <Notice tone="error" actions={
      <button type="button" className="quiet-button" onClick={() => void retry().catch(() => {})}>
        {french ? 'Réessayer d’enregistrer le brouillon' : 'Retry saving draft'}
      </button>}>{french ? 'Impossible d’enregistrer le brouillon sur cet appareil. Garde la leçon ouverte et réessaie avant de quitter.'
      : 'Your written draft could not be saved on this device. Keep this lesson open and retry saving before leaving.'}</Notice> : null;
}
