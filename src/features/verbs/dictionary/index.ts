import type { DictionaryEntry, VerbId } from '../../../contracts';
import { entries } from './english';
import { entries as frenchEntries } from './french';

import { entries as portugueseEntries } from './portuguese';

export { WIKTIONARY_NOTICE } from './english';
export { FRENCH_DICTIONARY_NOTICE } from './french';

/** Local reviewed excerpt only. Never fetch, generate, or guess missing dictionary fields. */
export function getPictureDictionaryEntry(verbId: VerbId | string): DictionaryEntry | null {
  return entries.get(verbId) ?? frenchEntries.get(verbId) ?? portugueseEntries.get(verbId) ?? null;
}
