import type { LessonMode } from '../contracts';

export const MODES = [
  { id: 'verb-image', title: 'Picture practice', short: 'Picture', description: 'Spot the action and write all three verb forms.', editableForms: 3 },
  { id: 'verb-visible', title: 'Verb practice', short: 'Verb', description: 'Fill in the past tense and past participle.', editableForms: 2 },
  { id: 'sentence', title: 'Sentence practice', short: 'Sentence', description: 'Translate from Spanish and identify the tense.', editableForms: 0 },
] as const;
export const spanishLessons = {
  'verb-image': { title: 'Imágenes', description: 'Identificá la acción y escribí las tres formas.' },
  'verb-visible': { title: 'Verbos', description: 'Completá el presente y el participio.' },
  sentence: { title: 'Frases', description: 'Traducí e identificá el tiempo verbal.' },
} satisfies Record<LessonMode, { title: string; description: string }>;

export function resolveMode(hash: string, fallback: LessonMode = 'verb-image'): LessonMode {
  return MODES.find(mode => hash === `#/${mode.id}`)?.id ?? fallback;
}
export function modeHref(mode: LessonMode): string { return `#/${mode}`; }
/** Only a lesson URL opens practice; empty and unknown routes show the catalog. */
export function resolveLessonRoute(hash: string): LessonMode | null {
  return MODES.find(mode => hash === modeHref(mode.id))?.id ?? null;
}
