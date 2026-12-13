import type { ProgressScope } from './pending-progress-store';
import type { ProgressQueueStatus } from './queued-progress-sink';
import { validateWrittenObservation, type UsageReceipt, type WrittenObservation, type WrittenUsageApi, type WrittenUsageStore } from './written-usage-store';

function isInteraction(row: WrittenObservation) { return row.kind === 'input' || row.kind === 'tap'; }

function matches(receipt: UsageReceipt | undefined, row: WrittenObservation) {
  return receipt && receipt.eventId === row.eventId && receipt.sequence === row.sequence
    && (receipt.status === 'recorded' || receipt.status === 'duplicate')
    && typeof receipt.observedAt === 'string' && Number.isFinite(Date.parse(receipt.observedAt))
    && (receipt.intervalId === null || typeof receipt.intervalId === 'string' && receipt.intervalId.length > 0);
}

/** The server issues the stream during practice entry or the standalone open request. */
export function createWrittenUsageQueue(options: {
  scope: ProgressScope; streamId: string; store: WrittenUsageStore; isCurrentUser: () => boolean;
} & Pick<WrittenUsageApi, 'written' | 'writtenBatch'>) {
  const scope = { ...options.scope };
  const staged: { eventId: string; kind: WrittenObservation['kind'] }[] = [];
  let chain: Promise<unknown> = Promise.resolve(); let inactive = false;
  let enqueueRevision = 0; let drainedThrough = 0;
  let batchSize = 1;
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
      for (let start = 0; start < rows.length;) {
        current();
        const first = rows[start]!;
        // Never delay an interaction to build a batch. Only catch up with rows
        // already persisted while offline or while the previous reply was pending.
        let end = start + 1;
        if (options.writtenBatch && options.store.acknowledgeBatch && isInteraction(first)) {
          while (end < rows.length && end - start < batchSize) {
            const next = rows[end]!;
            if (!isInteraction(next) || next.streamId !== first.streamId || next.sequence !== first.sequence + end - start) break;
            end++;
          }
        }
        const batch = rows.slice(start, end);
        let receipts: readonly UsageReceipt[];
        try {
          receipts = batch.length > 1 ? await options.writtenBatch!(batch) : [await options.written(first)];
        } catch { batchSize = 1; fail('transport'); }
        current();
        if (!Array.isArray(receipts) || receipts.length !== batch.length || batch.some((row, i) => !matches(receipts[i], row))) {
          batchSize = 1; fail('invalid-receipt');
        }
        if (batch.length === 1) {
          const limit = receipts[0]!.batchSize;
          batchSize = limit && Number.isSafeInteger(limit) && limit > 1 ? Math.min(limit, 64) : 1;
        }
        try {
          if (batch.length > 1) await options.store.acknowledgeBatch!(scope, batch);
          else await options.store.acknowledge(scope, first);
        } catch { fail('local-write'); }
        start = end;
        publish({ pending: Math.max(0, state.pending - batch.length) });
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
