/** Preserve UTF-16 offsets for the textarea and treat elisions and inversions as one word. */
export function sentenceWords(text: string) {
  return Array.from(text.matchAll(/[\p{L}\p{M}]+(?:['‘’\-][\p{L}\p{M}]+)*/gu), match => ({
    start: match.index, end: match.index + match[0].length, text: match[0],
    value: match[0].normalize('NFC').toLowerCase().replace(/['‘]/gu, '’'),
  }));
}
