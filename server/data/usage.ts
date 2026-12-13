import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { CallSegmentRef } from '../../src/contracts/session';
import { authorize, denyUnresolvedGrants } from '../accounts/authorization';
import type { AuthenticatedIdentity } from '../accounts/authorization';
import type { DataPolicy } from './repository';
import { exactKeys, requireId, requireRevision, RepositoryError, transaction } from './database';

export const WRITTEN_IDLE_MS = 120_000;
export const MAX_WRITTEN_BATCH = 64;
/** Producer-local seam pending integrator promotion. No browser timestamps or totals. */
export interface WrittenObservation { schemaVersion: 1; sessionId: string; streamId: string; eventId: string; sequence: number; kind: 'visible' | 'hidden' | 'input' | 'tap' }
export interface TutorObservation { schemaVersion: 1; segment: CallSegmentRef; eventId: string; sequence: number; kind: 'connected' | 'disconnected' }
export interface UsageReceipt { eventId: string; sequence: number; intervalId: string | null; observedAt: string; status: 'recorded' | 'duplicate' }
export interface UsageSummary {
  writtenMs: number; tutorConnectedMs: number; totalMs: number;
  orientativeTutorMs?: number | null; orientativeTotalMs?: number | null; writtenTrust: 'client-reported-interaction'; tutorTrust: 'server-observed-connection';
}
export interface UsagePorts {
  /** Test-only clock injection; production uses the database clock after acquiring the session lock. */
  now?: () => Date;
  /** Internal transport authority. Never bind this to a browser assertion/SDP-created response. */
  verifyTutorTransition?: (observation: TutorObservation) => Promise<boolean>;
}
interface StreamRow { id: string; visible: boolean; sequence: number; active_interval_id: string | null; last_observed_at: Date | null }
type Observation = { sessionId: string; eventId: string; sequence: number; kind: string };

/** The caller has authorized the actor and locked their open session in this transaction. */
export async function insertWrittenStream(client: PoolClient, sessionId: string): Promise<string> {
  const id = randomUUID();
  await client.query("INSERT INTO learning_time_streams(id,session_id,source) VALUES ($1,$2,'written')", [id, sessionId]);
  return id;
}

/** Called inside the existing session transaction, so time cannot extend beyond explicit stop/close. */
export async function finishUsage(client: PoolClient, sessionId: string, segmentId?: string, until?: Date) {
  await client.query(`UPDATE learning_time_intervals i SET ended_at=GREATEST(i.started_at,LEAST(COALESCE(i.ended_at,clock_timestamp()),COALESCE($3::timestamptz,clock_timestamp())))
    FROM learning_time_streams t WHERE i.stream_id=t.id AND t.session_id=$1 AND ($2::text IS NULL OR t.segment_id=$2) AND i.id=t.active_interval_id`, [sessionId, segmentId ?? null, until ?? null]);
  await client.query('UPDATE learning_time_streams SET active_interval_id=NULL,visible=false WHERE session_id=$1 AND ($2::text IS NULL OR segment_id=$2)', [sessionId, segmentId ?? null]);
}
export async function readUsageForWindow(client: PoolClient, userId: string, start: Date, end: Date, now?: Date): Promise<UsageSummary> {
  return readUsageForWindows(client,userId,[{start,end}],now);
}
export async function readUsageForWindows(client: PoolClient, userId: string, windows: readonly {start:Date|string;end:Date|string}[], now?: Date): Promise<UsageSummary> {
  // Union across disjoint historical timezone windows as well as sources/tabs/visits.
  const { rows } = await client.query<{ source: string; milliseconds: number }>(`WITH windows AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS w(start timestamptz,"end" timestamptz)), clipped AS (
    SELECT i.source,GREATEST(i.started_at,w.start) AS lo,
      LEAST(COALESCE(i.ended_at,$3::timestamptz,clock_timestamp()),w."end",COALESCE($3::timestamptz,clock_timestamp()),COALESCE(s.closed_at,w."end")) AS hi
    FROM learning_time_intervals i JOIN learning_sessions s ON s.id=i.session_id CROSS JOIN windows w WHERE s.user_id=$1
  ), unions AS (
    SELECT source,range_agg(tstzrange(lo,hi,'[)')) AS spans FROM clipped WHERE hi>lo GROUP BY source
    UNION ALL SELECT 'total',range_agg(tstzrange(lo,hi,'[)')) FROM clipped WHERE hi>lo
  ) SELECT source,COALESCE(sum(extract(epoch FROM (upper(span)-lower(span)))*1000),0)::float8 AS milliseconds
    FROM unions LEFT JOIN LATERAL unnest(spans) AS span ON true GROUP BY source`, [userId, JSON.stringify(windows), now ?? null]);
  const values = new Map(rows.map(row => [row.source, row.milliseconds]));
  return { writtenMs: values.get('written') ?? 0, tutorConnectedMs: values.get('tutor') ?? 0, totalMs: values.get('total') ?? 0,
    writtenTrust: 'client-reported-interaction', tutorTrust: 'server-observed-connection' };
}

export function createUsageRepository(pool: Pool, identity: AuthenticatedIdentity, policy: DataPolicy = { allowStructuredStorage: false, access: denyUnresolvedGrants }, ports: UsagePorts = {}) {
  const run = <T>(sessionId: string, work: (client: PoolClient, now: Date) => Promise<T>) => transaction(pool, async client => {
    await authorize(client, identity, policy.access, 'practice:own');
    if (!policy.allowStructuredStorage) throw new RepositoryError('policy-unresolved');
    requireId(sessionId);
    const session = await client.query<{ status: string }>('SELECT status FROM learning_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE', [sessionId, identity.userId]);
    if (!session.rows[0]) throw new RepositoryError('not-found');
    if (session.rows[0].status !== 'open') throw new RepositoryError('conflict');
    const now = ports.now?.() ?? (await client.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0]!.now;
    if (!Number.isFinite(now.getTime())) throw new RepositoryError('invalid-input');
    return work(client, now);
  });
  // Only consecutive input/tap observations can share a transition. All arrive at
  // the same database instant, so one interval update covers the entire new suffix.
  async function record(client: PoolClient, now: Date, inputs: readonly Observation[], stream: StreamRow, source: 'written' | 'tutor'): Promise<UsageReceipt[]> {
    const input = inputs.at(-1)!;
    for (const row of inputs) {
      requireId(row.eventId); requireRevision(row.sequence);
      if (row.sequence < 1) throw new RepositoryError('invalid-input');
    }
    const old = await client.query<{ event_id: string; fingerprint: string; result: UsageReceipt }>(
      'SELECT event_id,fingerprint,result FROM learning_time_receipts WHERE session_id=$1 AND event_id=ANY($2::text[])',
      [input.sessionId, inputs.map(row => row.eventId)]);
    const prior = new Map(old.rows.map(row => [row.event_id, row]));
    const receipts: UsageReceipt[] = [];
    const pending: { event_id: string; fingerprint: string; result: UsageReceipt }[] = [];
    for (const row of inputs) {
      const { eventId, sequence, kind } = row;
      const fingerprint = JSON.stringify([stream.id, sequence, kind, source]);
      const existing = prior.get(eventId);
      if (existing) {
        if (existing.fingerprint !== fingerprint || pending.length) throw new RepositoryError('conflict');
        receipts.push({ ...existing.result, status: 'duplicate' });
        continue;
      }
      if (sequence !== stream.sequence + pending.length + 1) throw new RepositoryError('conflict');
      const result: UsageReceipt = { eventId, sequence, intervalId: null, observedAt: now.toISOString(), status: 'recorded' };
      pending.push({ event_id: eventId, fingerprint, result });
      receipts.push(result);
    }
    if (!pending.length) return receipts;
    if (stream.last_observed_at && now < stream.last_observed_at) throw new RepositoryError('conflict');
    let active = stream.active_interval_id;
    let visible = stream.visible;
    if (input.kind === 'visible') visible = true;
    if (input.kind === 'hidden' || input.kind === 'disconnected') {
      visible = false;
      if (active) await client.query('UPDATE learning_time_intervals SET ended_at=GREATEST(started_at,LEAST(COALESCE(ended_at,$2),$2)) WHERE id=$1', [active, now]);
      active = null;
    }
    const activating = source === 'written' ? visible && ['input','tap'].includes(input.kind) : input.kind === 'connected';
    if (activating) {
      const interval = active ? await client.query<{ ended_at: Date | null }>('SELECT ended_at FROM learning_time_intervals WHERE id=$1', [active]) : null;
      if (!active || source === 'written' && interval?.rows[0]?.ended_at && interval.rows[0].ended_at < now) {
        active = randomUUID();
        await client.query('INSERT INTO learning_time_intervals(id,stream_id,session_id,source,started_at,ended_at) VALUES ($1,$2,$3,$4,$5,$6)',
          [active, stream.id, input.sessionId, source, now, source === 'written' ? new Date(now.getTime() + WRITTEN_IDLE_MS) : null]);
      } else if (source === 'written') await client.query('UPDATE learning_time_intervals SET ended_at=$2 WHERE id=$1', [active, new Date(now.getTime() + WRITTEN_IDLE_MS)]);
    }
    await client.query('UPDATE learning_time_streams SET sequence=$2,visible=$3,active_interval_id=$4,last_observed_at=$5 WHERE id=$1', [stream.id, input.sequence, visible, active, now]);
    for (const row of pending) row.result.intervalId = active;
    await client.query(`INSERT INTO learning_time_receipts(session_id,event_id,fingerprint,result)
      SELECT $1,event_id,fingerprint,result FROM jsonb_to_recordset($2::jsonb) AS r(event_id text,fingerprint text,result jsonb)`,
      [input.sessionId, JSON.stringify(pending)]);
    return receipts;
  }
  function writtenBatch(inputs: readonly WrittenObservation[]) {
    if (!Array.isArray(inputs) || !inputs.length || inputs.length > MAX_WRITTEN_BATCH) throw new RepositoryError('invalid-input');
    const first = inputs[0]!;
    const ids = new Set<string>();
    for (const input of inputs) {
      exactKeys(input, ['schemaVersion','sessionId','streamId','eventId','sequence','kind']);
      requireId(input.streamId); requireId(input.sessionId); requireId(input.eventId); requireRevision(input.sequence);
      if (input.schemaVersion !== 1 || typeof input.kind !== 'string' || !['visible','hidden','input','tap'].includes(input.kind)
        || input.sessionId !== first.sessionId || input.streamId !== first.streamId
        || (inputs.length > 1 && input.kind !== 'input' && input.kind !== 'tap')
        || input.sequence !== first.sequence + ids.size || ids.has(input.eventId)) throw new RepositoryError('invalid-input');
      ids.add(input.eventId);
    }
    return run(first.sessionId, async (client, now) => {
      const { rows } = await client.query<StreamRow>("SELECT * FROM learning_time_streams WHERE id=$1 AND session_id=$2 AND source='written'", [first.streamId, first.sessionId]);
      if (!rows[0]) throw new RepositoryError('not-found');
      return record(client, now, inputs, rows[0], 'written');
    });
  }
  return {
    /** One server-issued stream per mounted tab/exercise visit; identities are not client-supplied. */
    openWrittenStream: (sessionId: string) => run(sessionId, client => insertWrittenStream(client, sessionId)),
    writtenBatch,
    written: (input: WrittenObservation) => writtenBatch([input]).then(receipts => receipts[0]!),
    tutor(input: TutorObservation): Promise<UsageReceipt> {
      exactKeys(input, ['schemaVersion','segment','eventId','sequence','kind']); exactKeys(input.segment, ['sessionId','segmentId','connectionEpoch']);
      requireId(input.segment.segmentId); requireRevision(input.segment.connectionEpoch);
      if (input.schemaVersion !== 1 || !['connected','disconnected'].includes(input.kind)) throw new RepositoryError('invalid-input');
      return run(input.segment.sessionId, async (client, now) => {
        if (!ports.verifyTutorTransition || !await ports.verifyTutorTransition(input)) throw new RepositoryError('policy-unresolved');
        const segment = await client.query<{ ended: boolean }>('SELECT ended FROM learning_segments WHERE id=$1 AND session_id=$2 AND epoch=$3', [input.segment.segmentId, input.segment.sessionId, input.segment.connectionEpoch]);
        if (!segment.rows[0]) throw new RepositoryError('not-found');
        if (segment.rows[0].ended) throw new RepositoryError('conflict');
        await client.query("INSERT INTO learning_time_streams(id,session_id,source,segment_id) VALUES ($1,$2,'tutor',$3) ON CONFLICT(session_id,segment_id) DO NOTHING", [randomUUID(), input.segment.sessionId, input.segment.segmentId]);
        const { rows } = await client.query<StreamRow>('SELECT * FROM learning_time_streams WHERE session_id=$1 AND segment_id=$2', [input.segment.sessionId, input.segment.segmentId]);
        const receipts = await record(client, now, [{ ...input, sessionId: input.segment.sessionId }], rows[0]!, 'tutor');
        return receipts[0]!;
      });
    },
  };
}
