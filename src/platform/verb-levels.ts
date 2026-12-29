import { contentLanguage, type LearningLanguage } from '../contracts';
import { isVerbLevel, type VerbFilter, type VerbLevel, type VerbRating, type VerbRatings } from '../foundation/verb-levels';
import type { createApplicationClient } from './application-client';

type Request = ReturnType<typeof createApplicationClient>['json'];
type Change = 'saving' | 'failed' | 'conflict';
export interface LevelsSnapshot {
  totals?: VerbRatings['totals'];
  ratings: ReadonlyMap<string, VerbRating>;
  changes: ReadonlyMap<string, Change>;
  readFailed: boolean;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
function rating(row: unknown): VerbRating {
  if (!record(row) || typeof row.verbId !== 'string' || !/^(?:(?:fr|pt)-)?[a-z]{1,100}$/u.test(row.verbId)
    || !isVerbLevel(row.level) || !positive(row.revision)) throw new Error('Invalid verb rating');
  return { verbId: row.verbId, level: row.level, revision: row.revision };
}
function parse(value: unknown): VerbRatings {
  if (!record(value) || !record(value.totals) || !positive(value.totals.en) || !positive(value.totals.fr)
    || (value.totals.pt !== undefined && !positive(value.totals.pt)) || !Array.isArray(value.items)) throw new Error('Invalid verb inventory');
  // Older servers have no Portuguese inventory and cannot return ratings for it.
  const { en, fr, pt = 0 } = value.totals;
  const seen = new Set<string>();
  const remaining = { en, fr, pt };
  const items = value.items.map(item => {
    const row = rating(item);
    if (seen.has(row.verbId) || --remaining[contentLanguage(row.verbId)] < 0) throw new Error('Invalid verb inventory');
    seen.add(row.verbId);
    return row;
  });
  return { totals: { en, fr, pt }, items };
}

export function levelCounts(snapshot: LevelsSnapshot, language: LearningLanguage) {
  const counts: Record<VerbFilter, number> = { learn: 0, review: 0, known: 0, unrated: snapshot.totals?.[language] ?? 0 };
  for (const { verbId, level } of snapshot.ratings.values()) {
    if (level && contentLanguage(verbId) === language) {
      counts[level]++;
      counts.unrated--;
    }
  }
  return counts;
}

/** One store per signed-in student. Late responses can only advance a verb's revision. */
export function createVerbLevels(accountId: string, json: Request) {
  const headers = { 'x-learning-account': encodeURIComponent(accountId) };
  const request = (body?: unknown) => json('/api/learning/verb-levels', body, AbortSignal.timeout(15000), headers);
  const listeners = new Set<() => void>();
  let snapshot: LevelsSnapshot = { ratings: new Map(), changes: new Map(), readFailed: false };
  let reading: Promise<void> | undefined;
  function publish(patch: Partial<LevelsSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach(listener => listener());
  }
  function merge(items: VerbRating[]) {
    const ratings = new Map(snapshot.ratings);
    for (const row of items) {
      if ((ratings.get(row.verbId)?.revision ?? 0) < row.revision) ratings.set(row.verbId, row);
    }
    return ratings;
  }
  function refresh() {
    if (!reading) {
      reading = request().then(value => {
        const { totals, items } = parse(value);
        publish({ totals, ratings: merge(items), readFailed: false });
      }).catch(() => publish({ readFailed: true })).finally(() => { reading = undefined; });
    }
    return reading;
  }
  async function set(verbId: string, level: VerbLevel | null) {
    if (!snapshot.totals || snapshot.changes.get(verbId) === 'saving' || snapshot.readFailed) return;
    const expectedRevision = snapshot.ratings.get(verbId)?.revision ?? 0;
    publish({ changes: new Map(snapshot.changes).set(verbId, 'saving') });
    try {
      const row = rating(await request({ verbId, level, expectedRevision }));
      if (row.verbId !== verbId || row.level !== level || row.revision !== expectedRevision + 1) {
        throw new Error('Unexpected verb update');
      }
      const changes = new Map(snapshot.changes);
      changes.delete(verbId);
      publish({ ratings: merge([row]), changes });
    } catch (error) {
      const conflict = record(error) && error.status === 409;
      // A read already in flight may predate the other tab's write.
      if (reading) await reading;
      await refresh();
      publish({ changes: new Map(snapshot.changes).set(verbId, conflict ? 'conflict' : 'failed') });
    }
  }
  return {
    subscribe(callback: () => void) { listeners.add(callback); return () => { listeners.delete(callback); }; },
    getSnapshot: () => snapshot,
    load() { if (!snapshot.totals) return refresh(); },
    refresh, set,
  };
}
