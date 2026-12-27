import dictionary from '../../../content/fr/sentence-dictionary.json' with { type: 'json' };

interface Sense {
  domain?: string;
  definition: string;
  example: string;
  spanish: string;
}

export interface FrenchEntry {
  lemma: string;
  kind: string;
  plural?: string;
  forms?: readonly string[];
  senses: readonly Sense[];
}

const entries: FrenchEntry[] = Object.entries(dictionary).map(([lemma, entry]) => ({ lemma, ...entry }));
const byForm = new Map<string, FrenchEntry>();
for (const entry of entries) {
  byForm.set(entry.lemma.toLowerCase(), entry);
  if (entry.plural) byForm.set(entry.plural, entry);
  for (const form of entry.forms ?? []) byForm.set(form, entry);
}

/** Match only authored forms. Guessing a stem can change the part of speech. */
export function frenchEntry(word: string) {
  return byForm.get(word.normalize('NFC').toLowerCase().replace(/['‘]/gu, '’'));
}

/** The speech broker registers only fixed curriculum lines, never learner drafts. */
export function dictionaryReadings() {
  return entries.flatMap(entry => [entry.lemma, ...entry.senses.map(sense => sense.example)]);
}
