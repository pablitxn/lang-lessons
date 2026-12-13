import assert from 'node:assert/strict';
import test from 'node:test';
import { createWrittenUsageQueue } from '../src/features/progress/written-usage-queue';
import type { UsageReceipt, WrittenObservation, WrittenUsageStore } from '../src/features/progress/written-usage-store';

function barrier() {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  return { wait, release };
}

function fixture(batchSize?: number) {
  const pending: WrittenObservation[] = [];
  const sent: WrittenObservation[] = [];
  const batches: WrittenObservation[][] = [];
  const control = {
    current: true, reads: 0, sequence: 0,
    beforeAppend: async () => {},
    beforeSend: async (_row: WrittenObservation): Promise<UsageReceipt['status']> => 'recorded',
    batchReply: (results: UsageReceipt[]) => results,
  };
  const store: WrittenUsageStore = {
    async append({ sessionId }, streamId, eventId, kind) {
      await control.beforeAppend();
      const row: WrittenObservation = { schemaVersion: 1, sessionId, streamId, eventId, kind, sequence: ++control.sequence };
      pending.push(row);
      return row;
    },
    async list() { control.reads++; return structuredClone(pending); },
    async acknowledge(_, row) {
      assert.deepEqual(pending[0], row);
      pending.shift();
    },
    async acknowledgeBatch(_, rows) {
      assert.deepEqual(pending.slice(0, rows.length), rows);
      pending.splice(0, rows.length);
    },
  };
  const queue = createWrittenUsageQueue({
    scope: { userId: 'student', sessionId: 'session' }, streamId: 'stream', store,
    isCurrentUser: () => control.current,
    async written(row) {
      sent.push(row);
      const status = await control.beforeSend(row);
      return { eventId: row.eventId, sequence: row.sequence, intervalId: null, observedAt: '2026-10-18T12:00:00Z', status,
        ...(batchSize !== undefined && { batchSize }) };
    },
    async writtenBatch(rows) {
      batches.push([...rows]); sent.push(...rows);
      return control.batchReply(rows.map(({ eventId, sequence }) => ({
        eventId, sequence, intervalId: null, observedAt: '2026-10-18T12:00:00Z', status: 'recorded',
      })));
    },
  });
  return { queue, sent, batches, pending, control, store };
}

test('only consecutive interactions in the same stream share a negotiated bounded request', async () => {
  const { queue, sent, batches, pending, store } = fixture(3);
  const kinds = ['visible', 'input', 'tap', 'input', 'input', 'input', 'hidden', 'visible', 'input', 'input'] as const;
  await Promise.all(kinds.map(kind => queue.record(kind)));
  assert.deepEqual(sent.map(row => row.kind), kinds);
  assert.deepEqual(batches.map(batch => batch.map(row => row.sequence)), [[2, 3, 4], [5, 6], [9, 10]]);
  const scope = { userId: 'student', sessionId: 'session' };
  await store.append(scope, 'other-tab', 'one', 'input');
  await store.append(scope, 'stream', 'two', 'input');
  await queue.flush();
  assert.equal(batches.length, 3);
  assert.equal(pending.length, 0);
});

test('old servers and malformed limits keep single sends, and large limits are capped', async () => {
  for (const limit of [undefined, 0, 1, 2.5, 1024]) {
    const { queue, batches, sent } = fixture(limit);
    await Promise.all([queue.record('visible'), ...Array.from({ length: 66 }, () => queue.record('input'))]);
    assert.deepEqual(batches.map(rows => rows.length), limit === 1024 ? [64, 2] : []);
    assert.equal(sent.length, 67);
  }
});

test('a lost, partial, reordered or foreign batch reply retains every original for replay', async () => {
  for (const failure of ['lost', 'partial', 'reordered', 'foreign', 'logout']) {
    const { queue, control, pending, store, sent } = fixture(64);
    await queue.record('visible');
    const scope = { userId: 'student', sessionId: 'session' };
    const originals = await Promise.all(['one', 'two'].map(id => store.append(scope, 'stream', id, 'input')));
    control.batchReply = receipts => {
      if (failure === 'lost') throw new Error('Response lost');
      if (failure === 'partial') return receipts.slice(1);
      if (failure === 'reordered') return receipts.reverse();
      if (failure === 'foreign') receipts[1]!.eventId = 'wrong';
      if (failure === 'logout') control.current = false;
      return receipts;
    };
    await assert.rejects(queue.flush(), failure === 'logout' ? /identity-changed/ : failure === 'lost' ? /transport/ : /invalid-receipt/);
    assert.deepEqual(pending, originals);
    if (failure === 'logout') continue;
    control.beforeSend = async () => 'duplicate';
    await queue.flush();
    assert.deepEqual(sent.slice(-2), originals);
    assert.equal(pending.length, 0);
  }
});

test('a burst shares one durable scan after hydration and preserves every observation', async () => {
  const { queue, sent, pending, control, store } = fixture();
  const kinds = ['visible', 'tap', ...Array<WrittenObservation['kind']>(30).fill('input'), 'hidden'] as const;
  await Promise.all(kinds.map(kind => queue.record(kind)));
  assert.equal(control.reads, 2);
  assert.deepEqual(sent.map(row => row.kind), kinds);
  assert.deepEqual(sent.map(row => row.sequence), kinds.map((_, i) => i + 1));
  assert.equal(new Set(sent.map(row => row.eventId)).size, kinds.length);
  assert.deepEqual(queue.getSnapshot(), { phase: 'idle', pending: 0, unsaved: 0, error: null });
  await store.append({ userId: 'student', sessionId: 'session' }, 'other-tab', 'other-event', 'visible');
  await queue.flush();
  assert.equal(sent.at(-1)?.eventId, 'other-event');
  assert.equal(pending.length, 0);
});

test('input persists during a held request and flush waits for the last acknowledgment', async () => {
  const { queue, pending, control, sent } = fixture();
  const sending = barrier(); const first = barrier(); const saving = barrier(); const last = barrier();
  control.beforeSend = async row => {
    if (row.sequence === 1) { sending.release(); await first.wait; }
    if (row.sequence === 4) { saving.release(); await last.wait; }
    return 'recorded';
  };
  const persisted = barrier();
  const unsubscribe = queue.subscribe(() => {
    if (queue.getSnapshot().pending === 4 && !queue.getSnapshot().unsaved) persisted.release();
  });
  const start = queue.record('visible');
  await sending.wait;
  let flushed = false;
  const flush = queue.flush().then(() => { flushed = true; });
  const burst = [queue.record('tap'), queue.record('input'), queue.record('hidden')];
  await persisted.wait;
  unsubscribe();
  assert.deepEqual(pending.map(row => row.sequence), [1, 2, 3, 4]);
  first.release();
  await saving.wait;
  assert.equal(flushed, false);
  assert.equal(queue.getSnapshot().pending, 1);
  last.release();
  await Promise.all([start, flush, ...burst]);
  assert.equal(flushed, true);
  assert.deepEqual(sent.map(row => row.sequence), [1, 2, 3, 4]);
  assert.equal(control.reads, 4);
});

test('a lost reply keeps the durable identity and a subsequent flush accepts its duplicate receipt', async () => {
  const { queue, pending, control, sent } = fixture();
  control.beforeSend = async () => { throw new Error('Lost reply'); };
  await assert.rejects(queue.record('input'), /transport/);
  assert.deepEqual(queue.getSnapshot(), { phase: 'error', pending: 1, unsaved: 0, error: 'transport' });
  assert.deepEqual(pending, sent);
  control.beforeSend = async () => 'duplicate';
  await queue.flush();
  assert.deepEqual(sent[0], sent[1]);
  assert.equal(pending.length, 0);
});

test('a failed local write stays staged and can be retried before sending', async () => {
  const { queue, control, sent } = fixture();
  control.beforeAppend = async () => { throw new Error('Local write failed'); };
  await assert.rejects(queue.record('tap'), /local-write/);
  assert.deepEqual(queue.getSnapshot(), { phase: 'error', pending: 0, unsaved: 1, error: 'local-write' });
  assert.equal(sent.length, 0);
  control.beforeAppend = async () => {};
  await queue.flush();
  assert.deepEqual(sent.map(row => row.kind), ['tap']);
});

test('an account change during transport leaves the pending burst with its original owner', async () => {
  const { queue, control, sent, pending } = fixture();
  control.beforeSend = async () => { control.current = false; return 'recorded'; };
  const records = [queue.record('visible'), queue.record('input')];
  await Promise.all(records.map(record => assert.rejects(record, /identity-changed/)));
  assert.equal(sent.length, 1);
  assert.deepEqual(pending.map(row => row.kind), ['visible', 'input']);
  assert.deepEqual(queue.getSnapshot(), { phase: 'inactive', pending: 2, unsaved: 0, error: 'identity-changed' });
});
