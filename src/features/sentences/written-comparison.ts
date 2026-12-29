import { alignGraphemes } from '../../assessment/spelling';
import { contentLanguage, type LearningLanguage, type SentenceEntry, type WrittenTranslationReview } from '../../contracts';

/** UTF-16 code units, matching the native input maxLength attribute. */
export const MAX_WRITTEN_TRANSLATION_LENGTH = 1000;
type Alternative = SentenceEntry['alternatives'][number];
export interface WrittenComparisonSegment { text: string; different: boolean; gap: boolean }
export interface ReviewedComparisonSegment extends WrittenComparisonSegment { hint?: string }
export interface WrittenComparisonResult {
  status: 'empty' | 'matched' | 'different' | 'too-long';
  submittedText: string;
  segments: WrittenComparisonSegment[];
  matchedAlternative?: Alternative;
  closestAlternative?: Alternative;
  missingQuestionMark?: boolean;
}
interface Unit { value: string; indices: number[] }
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
// Each character in this subset of printable Latin text occupies one UTF-16 unit,
// even after lowercasing. Use the segmenter for combining marks, emoji and CRLF.
const simpleLatin = /^[\x20-\x7e\u00a0-\u00ffŒœ‘’“”\u202f]*$/u;
function splitGraphemes(text: string): string[] {
  return simpleLatin.test(text) ? text.split('') : Array.from(segmenter.segment(text), part => part.segment);
}

const contractions: Readonly<Record<string, string>> = {
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are',
  "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "he'll": 'he will', "she'll": 'she will',
  "it'll": 'it will', "we'll": 'we will', "they'll": 'they will',
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not',
  "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not',
  "can't": 'can not', cannot: 'can not', "couldn't": 'could not',
  "won't": 'will not', "wouldn't": 'would not', "shouldn't": 'should not',
  "mustn't": 'must not', "needn't": 'need not',
};

function fold(text: string) {
  return text.normalize('NFC').toLowerCase().replace(/[‘’]/gu, "'").replace(/[“”]/gu, '"');
}

function normalize(text: string, language: LearningLanguage) {
  const graphemes = splitGraphemes(text);
  const folded = simpleLatin.test(text) ? fold(text) : undefined;
  const units: Unit[] = [];
  graphemes.forEach((part, index) => {
    const value = folded?.[index] ?? fold(part);
    if (/^\s+$/u.test(value)) {
      if (units.at(-1)?.value === ' ') units.at(-1)!.indices.push(index);
      else units.push({ value: ' ', indices: [index] });
    } else units.push({ value, indices: [index] });
  });
  while (units[0]?.value === ' ') units.shift();
  while (units.at(-1)?.value === ' ' || /^[.!?]$/u.test(units.at(-1)?.value ?? '')) units.pop();

  // Expand auxiliary contractions only for English.
  // Keep accents significant while normalizing Unicode and typographic apostrophes.
  if (language !== 'en') return { graphemes, units };
  const expanded: Unit[] = [];
  for (let start = 0; start < units.length;) {
    if (!/^[a-z']$/u.test(units[start]!.value)) { expanded.push(units[start++]!); continue; }
    let end = start + 1;
    while (end < units.length && /^[a-z']$/u.test(units[end]!.value)) end++;
    const token = units.slice(start, end);
    const word = token.map(unit => unit.value).join('');
    const expansion = Object.hasOwn(contractions, word) ? contractions[word] : undefined;
    if (expansion) {
      const indices = token.flatMap(unit => unit.indices);
      expanded.push(...[...expansion].map(value => ({ value, indices })));
    } else expanded.push(...token);
    start = end;
  }
  return { graphemes, units: expanded };
}

// Latin drafts can be compared as strings without allocating per-character
// source indices. Detailed feedback still uses the original grapheme positions.
function latinKey(text: string, language: LearningLanguage): string {
  // Every character in simpleLatin is already NFC. Most drafts only need
  // lowercasing and a trailing punctuation check.
  let key = (/[‘’“”]/u.test(text) ? fold(text) : text.toLowerCase()).trimStart();
  if (/  |[\u00a0\u202f]/u.test(key)) key = key.replace(/\s+/gu, ' ');
  let end = key.length;
  while (end && ' .!?'.includes(key[end - 1]!)) end--;
  key = key.slice(0, end);
  if (language !== 'en' || (!key.includes("'") && !key.includes('cannot'))) return key;
  return key.replace(/[a-z']+/gu, word => Object.hasOwn(contractions, word) ? contractions[word]! : word);
}

// Cache only authored examples. A draft must never become part of this cache.
const referenceCache = new WeakMap<Alternative, { text: string; language: LearningLanguage; targets: string[] }>();

/** Generate ambiguous contractions only from explicit, authored auxiliaries. */
function targetVariants(alternative: Alternative, language: LearningLanguage): string[] {
  const { text } = alternative;
  const cached = referenceCache.get(alternative);
  if (cached?.language === language && cached.text === text) return cached.targets;
  const normalized = simpleLatin.test(text) ? latinKey(text, language) : normalize(text, language).units.map(unit => unit.value).join('');
  const targets = [normalized];
  for (let i = 0; language === 'en' && i < targets.length && targets.length < 32; i++) {
    const current = targets[i]!;
    for (const match of current.matchAll(/\b(i|you|he|she|it|we|they) (is|has|had|would)\b/gu)) {
      const suffix = match[2] === 'is' || match[2] === 'has' ? "'s" : "'d";
      const variant = current.slice(0, match.index) + match[1] + suffix + current.slice(match.index + match[0].length);
      if (!targets.includes(variant)) targets.push(variant);
      if (targets.length === 32) break;
    }
  }
  referenceCache.set(alternative, { text, language, targets });
  return targets;
}

function plainSegments(text: string): WrittenComparisonSegment[] {
  return text ? [{ text, different: false, gap: false }] : [];
}

/** Reference distance is not an error verdict; mark only reviewed, grounded issues. */
export function reviewedFeedbackSegments(result: WrittenComparisonResult, review?: WrittenTranslationReview): ReviewedComparisonSegment[] {
  if (result.status !== 'different' || review?.status !== 'needs-revision') return plainSegments(result.submittedText);
  const issues = review.issues.map(issue => ({ ...issue, start: result.submittedText.indexOf(issue.text) })).sort((a, b) => a.start - b.start);
  const segments: ReviewedComparisonSegment[] = [];
  let offset = 0;
  for (const issue of issues) {
    // The boundary parser normally guarantees this; rendering still fails neutral.
    if (issue.start < offset || !issue.text || result.submittedText.indexOf(issue.text, issue.start + 1) !== -1) return plainSegments(result.submittedText);
    if (issue.start > offset) segments.push({ text: result.submittedText.slice(offset, issue.start), different: false, gap: false });
    segments.push({ text: issue.text, different: true, gap: false, hint: issue.hint });
    offset = issue.start + issue.text.length;
  }
  if (offset < result.submittedText.length) segments.push({ text: result.submittedText.slice(offset), different: false, gap: false });
  return segments;
}

/** Practice only needs the authored match. Detailed comparisons also locate the nearest reference. */
export function compareWrittenTranslation(
  text: string, alternatives: SentenceEntry['alternatives'],
  language: LearningLanguage = contentLanguage(alternatives[0]?.tense ?? ''),
  detail: 'alignment' | 'verdict' = 'alignment',
): WrittenComparisonResult {
  if (!text) return { submittedText: text, segments: [], status: 'empty' };
  const segments = plainSegments(text);
  if (text.length > MAX_WRITTEN_TRANSLATION_LENGTH) return { submittedText: text, segments, status: 'too-long' };
  const segmented = simpleLatin.test(text) ? undefined : normalize(text, language);
  // Only the first reference can bypass normalization. An earlier normalized
  // match owns the tense even if a later example is byte-for-byte identical.
  const first = alternatives[0];
  if (!segmented && first?.text === text && /[^\s.!?]/u.test(text)) {
    return { submittedText: text, segments, status: 'matched', matchedAlternative: first };
  }
  const key = segmented ? segmented.units.map(unit => unit.value).join('') : latinKey(text, language);
  if (!key) return { submittedText: text, segments, status: 'empty' };
  for (const alternative of alternatives) {
    if (!targetVariants(alternative, language).includes(key)) continue;
    if (segmented) {
      const target = splitGraphemes(key);
      if (target.length !== segmented.units.length || !segmented.units.every((unit, i) => unit.value === target[i])) continue;
    }
    // A yes/no question can have the same word order as an assertion.
    const needsQuestionMark = language === 'pt' ? alternative.text.trimEnd().endsWith('?')
      : language === 'fr' && /^(?:tu|vous)\s.+\?$/iu.test(alternative.text.trim());
    if (needsQuestionMark && !text.trimEnd().endsWith('?')) {
      return { submittedText: text, segments, status: 'different', closestAlternative: alternative, missingQuestionMark: true };
    }
    return { submittedText: text, segments, status: 'matched', matchedAlternative: alternative };
  }
  if (detail === 'verdict' || !alternatives.length) return { submittedText: text, segments, status: 'different' };

  const input = segmented ?? normalize(text, language);
  const values = input.units.map(unit => unit.value);
  let closest: { alternative: Alternative; alignment: ReturnType<typeof alignGraphemes> } | undefined;
  for (const alternative of alternatives) {
    for (const target of targetVariants(alternative, language)) {
      const alignment = alignGraphemes(values, splitGraphemes(target));
      if (!closest || alignment.distance < closest.alignment.distance) closest = { alternative, alignment };
    }
  }
  if (!closest) return { submittedText: text, segments, status: 'different' };

  const different = new Set(closest.alignment.incorrectGraphemeIndices.flatMap(index => input.units[index]!.indices));
  const gaps = new Set(closest.alignment.missingGraphemeIndices.map(index =>
    input.units[index]?.indices[0] ?? ((input.units.at(-1)?.indices.at(-1) ?? -1) + 1)));
  const aligned: WrittenComparisonSegment[] = [];
  input.graphemes.forEach((part, index) => {
    if (gaps.has(index)) aligned.push({ text: '', different: true, gap: true });
    aligned.push({ text: part, different: different.has(index), gap: false });
  });
  if (gaps.has(input.graphemes.length)) aligned.push({ text: '', different: true, gap: true });
  return { submittedText: text, status: 'different', segments: aligned, closestAlternative: closest.alternative };
}

/** Show complete learner words and explicit omission positions without supplying answers. */
export function writtenFeedbackSegments(result: WrittenComparisonResult, language: LearningLanguage = 'en'): WrittenComparisonSegment[] {
  if (result.status !== 'different' || !result.closestAlternative) return result.segments;
  const input = normalize(result.submittedText, language);
  const words: Unit[] = [];
  let word: Unit | undefined;
  for (const unit of input.units) {
    if (unit.value === ' ') { word = undefined; continue; }
    if (!word) { word = { value: '', indices: [] }; words.push(word); }
    word.value += unit.value;
    word.indices.push(...unit.indices);
  }
  let closest: ReturnType<typeof alignGraphemes> | undefined;
  for (const variant of targetVariants(result.closestAlternative, language)) {
    const target = variant.split(/\s+/u).filter(Boolean);
    const alignment = alignGraphemes(words.map(item => item.value), target);
    if (!closest || alignment.distance < closest.distance) closest = alignment;
  }
  if (!closest) return result.segments;
  const different = new Set(closest.incorrectGraphemeIndices.flatMap(index => words[index]!.indices));
  const gaps = new Set(closest.missingGraphemeIndices.map(index =>
    words[index]?.indices[0] ?? ((words.at(-1)?.indices.at(-1) ?? -1) + 1)));
  const segments: WrittenComparisonSegment[] = [];
  input.graphemes.forEach((part, index) => {
    if (gaps.has(index)) segments.push({ text: '', different: true, gap: true });
    const previous = segments.at(-1);
    const marked = different.has(index);
    if (previous && !previous.gap && previous.different === marked) previous.text += part;
    else segments.push({ text: part, different: marked, gap: false });
  });
  if (gaps.has(input.graphemes.length)) segments.push({ text: '', different: true, gap: true });
  return segments;
}
