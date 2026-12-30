import type { StoragePort } from '../../platform/settings-store';

export type Mark = 'again' | 'practiced';
export type Marks = Partial<Record<string, Mark>>;

export function reviewKey(locale: string, accountId: string) {
  return `lang-lessons.oral.v1:${locale}:${accountId}`;
}

export function readMarks(storage: StoragePort | undefined, key: string, ids: readonly string[]): Marks {
  try {
    const raw = storage?.getItem(key);
    if (!raw || raw.length > 8192) return {};
    const marks: unknown = JSON.parse(raw);
    if (!marks || typeof marks !== 'object' || Array.isArray(marks)) return {};
    return Object.fromEntries(Object.entries(marks).filter(([id, value]) =>
      ids.includes(id) && (value === 'again' || value === 'practiced')));
  } catch { return {}; }
}

/** A drill appears once per pass even if the learner defers every item for review. */
export function practiceOrder(drills: readonly { id: string }[], marks: Marks) {
  const ids = drills.map(item => item.id);
  const remaining = [...ids.filter(id => !marks[id]), ...ids.filter(id => marks[id] === 'again')];
  return remaining.length ? remaining : ids;
}
