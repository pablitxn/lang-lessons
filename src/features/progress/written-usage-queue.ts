import type { ProgressScope } from './pending-progress-store';
import type { ProgressQueueStatus } from './queued-progress-sink';
import { validateWrittenObservation, type UsageReceipt, type WrittenObservation, type WrittenUsageStore } from './written-usage-store';

/** The server issues the stream during practice entry or the standalone open request. */
export function createWrittenUsageQueue(options: {
  scope: ProgressScope; streamId: string; store: WrittenUsageStore; isCurrentUser: () => boolean;
  written: (observation: WrittenObservation) => Promise<UsageReceipt>;
}) {
  const scope = { ...options.scope };
  const staged: { eventId: string; kind: WrittenObservation['kind'] }[] = [];
  let chain: Promise<unknown> = Promise.resolve(); let inactive = false;
  let enqueueRevision = 0; let drainedThrough = 0;
  let state: ProgressQueueStatus = { phase: 'loading', pending: 0, unsaved: 0, error: null };
  const listeners = new Set<() => void>();
  function publish(patch: Partial<ProgressQueueStatus>) { state = Object.freeze({ ...state, ...patch, unsaved: staged.length }); for (const listener of listeners) listener(); }
  function fail(error: NonNullable<ProgressQueueStatus['error']>): never { publish({ phase: error === 'identity-changed' ? 'inactive' : 'error', error }); throw new Error(`Written activity sync failed: ${error}.`); }
  function current() { if (inactive || !options.isCurrentUser()) fail('identity-changed'); }
  function serialize<T>(work: () => Promise<T>) { const result = chain.then(work); chain = result.catch(() => {}); return result; }
  // Hydrate once before counting local appends. Further writes never wait on transport.
  let localWrites = serialize(async () => {
    try { const count = (await options.store.list(scope)).length; publish({ pending: count, phase: inactive || !options.isCurrentUser() ? 'inactive' : count || staged.length ? 'pending' : 'idle' }); }
    catch { publish({ phase: 'error', error: 'local-write' }); }
  });
  function persist(): Promise<void> {
    if (!staged.length) return localWrites;
    const saved = localWrites.then(async () => {
      while (staged.length) {
        const event = staged[0]!;
        try { await options.store.append(scope, options.streamId, event.eventId, event.kind); } catch { fail('local-write'); }
        staged.shift();
        publish({ pending: state.pending + 1, phase: inactive || !options.isCurrentUser() ? 'inactive' : 'pending' });
      }
    });
    localWrites = saved.catch(() => {});
    return saved;
  }
  async function drain(revision?: number) {
    // An earlier drain can already have acknowledged this record. Explicit
    // flushes always inspect durable storage, including work from other tabs.
    current();
    if (revision !== undefined && revision <= drainedThrough) return;
    for (;;) {
      await persist();
      if (staged.length) continue;
      const observedEnqueueRevision = enqueueRevision;
      current(); let rows: readonly WrittenObservation[];
      try { rows = (await options.store.list(scope)).map(row => validateWrittenObservation(scope, row)); } catch { fail('local-write'); }
      current();
      publish({ phase: 'syncing', pending: rows.length, error: null });
      for (const row of rows) {
        current(); let receipt: UsageReceipt;
        try { receipt = await options.written(row); } catch { fail('transport'); }
        current();
        if (!receipt || receipt.eventId !== row.eventId || receipt.sequence !== row.sequence
          || !['recorded', 'duplicate'].includes(receipt.status) || !Number.isFinite(Date.parse(receipt.observedAt))
          || !(receipt.intervalId === null || typeof receipt.intervalId === 'string' && receipt.intervalId.length > 0)) fail('invalid-receipt');
        try { await options.store.acknowledge(scope, row); } catch { fail('local-write'); }
        publish({ pending: Math.max(0, state.pending - 1) });
      }
      current();
      if (staged.length || enqueueRevision !== observedEnqueueRevision) continue;
      drainedThrough = observedEnqueueRevision;
      publish({ phase: 'idle', pending: 0, error: null }); return;
    }
  }
  return {
    record(kind: WrittenObservation['kind']) {
      current(); staged.push({ eventId: crypto.randomUUID(), kind }); const revision = ++enqueueRevision;
      publish({ phase: 'pending', error: null }); return persist().then(() => serialize(() => drain(revision)));
    },
    flush: () => persist().then(() => serialize(drain)),
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    deactivate() { inactive = true; publish({ phase: 'inactive', error: 'identity-changed' }); },
  };
}
