import { sentenceWords } from './sentence-words';

export interface WordGloss {
  meaning: string;
  expression?: { text: string; meaning: string };
}

export interface WordEntry {
  lemma: string;
  kind: string;
  plural?: string;
  forms?: readonly string[];
  senses: readonly { domain?: string; definition: string; example: string; spanish: string }[];
}

export function createGlossary(meanings: ReadonlyMap<string, string>, expressions: ReadonlyMap<string, string>,
  wordMeaning = (tokens: ReturnType<typeof sentenceWords>, index: number) => meanings.get(tokens[index]!.value)) {
  function expressionAt(draft: string, tokens: ReturnType<typeof sentenceWords>, start: number, length: number) {
    const last = tokens[start + length - 1];
    if (!last) return;
    const text = draft.slice(tokens[start]!.start, last.end);
    if (/[^\p{L}\p{M}'‘’\-\s]/u.test(text)) return;
    const meaning = expressions.get(tokens.slice(start, start + length).map(token => token.value).join(' '));
    if (meaning) return { text, meaning };
  }

  /** Read the accepted sentence in order. A phrase replaces its individual
   * words in the overview, but those words remain directly selectable. */
  function overview(draft: string) {
    const tokens = sentenceWords(draft);
    const entries: { text: string; meaning: string | undefined; start: number }[] = [];
    for (let i = 0; i < tokens.length;) {
      const token = tokens[i]!;
      const three = expressionAt(draft, tokens, i, 3);
      const phrase = three ?? expressionAt(draft, tokens, i, 2);
      entries.push({ start: token.start, text: phrase?.text ?? token.text, meaning: phrase?.meaning ?? wordMeaning(tokens, i) });
      i += three ? 3 : phrase ? 2 : 1;
    }
    return entries;
  }

  function gloss(draft: string, offset: number): WordGloss | undefined {
    const tokens = sentenceWords(draft);
    const selected = tokens.findIndex(token => token.start === offset);
    if (selected < 0) return;
    const meaning = wordMeaning(tokens, selected);
    if (!meaning) return;
    // Look for the longest contiguous expression. A comma or a repeated word
    // elsewhere in the sentence must not change the selected meaning.
    for (let length = 3; length >= 2; length--) {
      for (let start = Math.max(0, selected - length + 1); start <= selected; start++) {
        const expression = expressionAt(draft, tokens, start, length);
        if (expression) return { meaning, expression };
      }
    }
    return { meaning };
  }
  return { overview, gloss };
}
