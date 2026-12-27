import { sentenceWords } from './sentence-words';

/** Supplementary teaching material cannot change the translation verdict. */
export interface TeachingExample {
  explanation: string;
  example: string;
  translation: string;
  question: string;
}

export function selectedPassage(draft: string, range: unknown): string | undefined {
  if (!range || typeof range !== 'object' || Array.isArray(range) || Object.keys(range).length !== 2
    || !('start' in range) || !('end' in range)) return;
  const { start, end } = range;
  if (typeof start !== 'number' || typeof end !== 'number' || !Number.isInteger(start) || !Number.isInteger(end)
    || start < 0 || end <= start || end > draft.length || end - start > 200) return;
  const tokens = sentenceWords(draft);
  if (tokens.some(word => word.start < start && start < word.end || word.start < end && end < word.end)) return;
  const passage = draft.slice(start, end);
  return /\p{L}/u.test(passage) ? passage : undefined;
}

function line(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.trim().length >= 5 && value.length <= limit
    && /\p{L}/u.test(value) && !/[\p{Cc}\p{Cf}<>\u2028\u2029]/u.test(value) && !/(?:https?:|www\.)/iu.test(value);
}

// Compare complete words across punctuation, case, and omitted accents.
const normalizedWords = (text: string) => sentenceWords(text).map(word => word.value.normalize('NFKD').replace(/\p{M}/gu, ''));

/** Reject an example that simply completes the exercise or echoes its solution. */
export function parseTeachingExample(value: unknown, alternatives: readonly { text: string }[]): TeachingExample | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 4
    || !('explanation' in value) || !('example' in value) || !('translation' in value) || !('question' in value)) return null;
  const { explanation, example, translation, question } = value;
  if (!line(explanation, 260) || !line(example, 150) || !line(translation, 180) || !line(question, 160)
    || !question.trim().endsWith('?')) return null;
  const tokens = normalizedWords(example);
  if (tokens.length < 2) return null;
  const normalized = ' ' + tokens.join(' ') + ' ';
  const guidance = [explanation, translation, question].map(field => ' ' + normalizedWords(field).join(' ') + ' ');
  if (guidance.includes(normalized)) return null;
  for (const { text } of alternatives) {
    const target = ' ' + normalizedWords(text).join(' ') + ' ';
    if (normalized.includes(target) || target.includes(normalized) || guidance.some(field => field.includes(target))) return null;
    for (let i = 0; i + 3 <= tokens.length; i++) {
      if (target.includes(' ' + tokens.slice(i, i + 3).join(' ') + ' ')) return null;
    }
  }
  return { explanation: explanation.trim(), example: example.trim(), translation: translation.trim(), question: question.trim() };
}
