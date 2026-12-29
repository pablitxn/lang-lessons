/** Synchronous curriculum API for consumers that need all languages. */
import { contentLanguage, type VerbEntry, type EnglishVerbEntry, type EnglishVerbId, type LearningLanguage, type VerbId } from '../contracts';
import { PORTUGUESE_VERBS } from './verbs-pt';
import { PORTUGUESE_VERB_PHOTOS } from './verb-photos-pt';
import { VERBS } from './verbs-en';
import { FRENCH_VERBS } from './verbs-fr';
import { VERB_PHOTOS } from './verb-photos-en';
import { FRENCH_VERB_PHOTOS } from './verb-photos-fr';
import { findPhoto, pictureInformation } from './verb-photo';

export { VERB_CUE_BRIEFS } from './verbs-en';
export { VERBS, FRENCH_VERBS, PORTUGUESE_VERBS, VERB_PHOTOS, FRENCH_VERB_PHOTOS, PORTUGUESE_VERB_PHOTOS };
export const ALL_VERBS: readonly VerbEntry[] = [...VERBS, ...FRENCH_VERBS, ...PORTUGUESE_VERBS];
export function verbsForLanguage(language: LearningLanguage = 'en'): readonly VerbEntry[] { return { en: VERBS, fr: FRENCH_VERBS, pt: PORTUGUESE_VERBS }[language]; }
export function photosForLanguage(language: LearningLanguage = 'en') { return { en: VERB_PHOTOS, fr: FRENCH_VERB_PHOTOS, pt: PORTUGUESE_VERB_PHOTOS }[language]; }

export function photosForVerb(id: VerbId) {
  return photosForLanguage(contentLanguage(id)).filter(photo => photo.verbId === id);
}

export function findVerbPhoto(id: VerbId, src: string) {
  return findPhoto(photosForLanguage(contentLanguage(id)), id, src);
}

export function verbPictureInformation(verb: VerbEntry): string {
  return pictureInformation(photosForLanguage(verb.language), verb);
}

/** Select once when creating an exercise, never during render or a helper toggle. */
export function pickVerbPhoto(id: VerbId, random: () => number = Math.random) {
  const photos = photosForVerb(id);
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new RangeError('Random sample must be finite and within [0, 1).');
  }
  const photo = photos[Math.floor(sample * photos.length)];
  if (!photo) throw new Error(`No reviewed photograph for ${id}.`);
  return photo;
}

/** Uniform selection within the chosen language, without an immediate repeat. */
export function pickNextVerb(previous?: EnglishVerbId, random?: () => number, photoRandom?: () => number): EnglishVerbEntry;
export function pickNextVerb(previous: VerbId | undefined, random: (() => number) | undefined, photoRandom: (() => number) | undefined, language: LearningLanguage): VerbEntry;
export function pickNextVerb(previous?: VerbId, random: () => number = Math.random, photoRandom: () => number = Math.random, language: LearningLanguage = 'en'): VerbEntry {
  const candidates = verbsForLanguage(language).filter(verb => verb.id !== previous);
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new RangeError('Random sample must be finite and within [0, 1).');
  }
  const verb = candidates[Math.floor(sample * candidates.length)]!;
  const photo = pickVerbPhoto(verb.id, photoRandom);
  return { ...verb, image: { src: photo.src, alt: photo.alt, attribution: photo.attribution } };
}
