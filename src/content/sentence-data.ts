import type englishReference from '../../content/en-wp-03/sentences.json';

export function difficulty(value: number): 1 | 2 | 3 {
  if (value === 1 || value === 2 || value === 3) return value;
  throw new Error(`Unsupported authored difficulty: ${value}`);
}

// Keep authored explanation metadata local to the curriculum, outside the wire format.
type EnglishReference = (typeof englishReference.sentences)[number];
const contexts = new Map<string, EnglishReference>();
export function indexEnglishContexts(rows: readonly EnglishReference[]) {
  for (const row of rows) contexts.set(row.id, row);
}
export function englishContext(id: string) { return contexts.get(id); }
