import type { DictionaryEntry, DictionarySource, SourcedDictionaryText } from '../../../contracts';
import frenchSnapshot from './french.snapshot.json';

export const FRENCH_DICTIONARY_NOTICE = {
  snapshotId: frenchSnapshot.snapshotId, licenseUrl: frenchSnapshot.licenseUrl,
  modifications: frenchSnapshot.modifications,
} as const;
export const entries: ReadonlyMap<string, DictionaryEntry> = new Map<string, DictionaryEntry>(frenchSnapshot.entries.map(entry => {
  const source: DictionarySource = Object.freeze({ url: entry.sourceUrl, snapshotId: frenchSnapshot.snapshotId,
    retrievedOn: entry.retrievedOn, contentHash: entry.contentHash, license: frenchSnapshot.license,
    attribution: `${frenchSnapshot.attribution} — ${entry.content.lemma}` });
  const originalExampleSource: DictionarySource = Object.freeze({ ...source,
    url: 'https://github.com/pablitxn/lang-lessons/blob/main/content/fr/verbs.json',
    snapshotId: `lang-lessons-fr-curriculum-${entry.retrievedOn}`, license: 'Original Lang Lessons curriculum',
    attribution: 'Lang Lessons · ejemplo didáctico original; no es una cita del diccionario',
  });
  const sourced = (text: string): SourcedDictionaryText => Object.freeze({ text, source });
  const content = entry.content;
  return [entry.id, Object.freeze({ lemma: content.lemma,
    pronunciations: Object.freeze([{ dialect: content.pronunciation.label, notation: sourced(content.pronunciation.ipa) }]),
    senses: Object.freeze([Object.freeze({ id: `${entry.id}:everyday-sense`,
      partOfSpeech: sourced(content.partOfSpeech), definition: sourced(content.definition),
      examples: Object.freeze(content.examples.map(text => Object.freeze({ text, source: originalExampleSource }))),
    })]),
  })];
}));
