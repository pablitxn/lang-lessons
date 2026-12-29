import type { DictionaryEntry, DictionarySource } from '../../../contracts';
import { PORTUGUESE_VERBS } from '../../../content/verbs-pt';
import hashes from '../../../../content/pt/dictionary-hashes.json' with { type: 'json' };

const digests = new Map(Object.entries(hashes));
export const entries: ReadonlyMap<string, DictionaryEntry> = new Map(PORTUGUESE_VERBS.map(verb => {
  const source: DictionarySource = {
    url: 'https://github.com/pablitxn/lang-lessons/blob/main/content/pt/verbs.json',
    snapshotId: 'lang-lessons-pt-2026-12-29', retrievedOn: '2026-12-29', contentHash: 'sha256:' + digests.get(verb.id)!,
    license: 'Original Lang Lessons curriculum', attribution: 'Lang Lessons · Português do Brasil',
  };
  const sourced = (text: string) => ({ text, source });
  return [verb.id, {
    lemma: verb.lemma,
    pronunciations: [{ dialect: 'Brasil', notation: sourced(verb.forms.infinitive.ipa) }],
    senses: [{
      id: verb.id + ':everyday', partOfSpeech: sourced('Verbo'), definition: sourced(verb.definition),
      examples: verb.examples.present.map(sourced),
    }],
  }];
}));
