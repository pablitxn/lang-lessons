import type { LessonMode } from '../contracts';

export const MODES = [
  { id: 'verb-image', title: 'Picture practice', short: 'Picture', description: 'Spot the action and write all three verb forms.', editableForms: 3 },
  { id: 'verb-visible', title: 'Verb practice', short: 'Verb', description: 'Fill in the past tense and past participle.', editableForms: 2 },
  { id: 'sentence', title: 'Sentence practice', short: 'Sentence', description: 'Translate from Spanish and identify the tense.', editableForms: 0 },
] as const;
export const frenchLessons = {
  'verb-image': { title: 'Images', description: 'Repère l’action et écris les trois formes du verbe.' },
  'verb-visible': { title: 'Verbes', description: 'Conjugue le verbe au présent et au participe passé.' },
  sentence: { title: 'Phrases', description: 'Traduis de l’espagnol et identifie le temps du verbe.' },
} satisfies Record<LessonMode, { title: string; description: string }>;

export function resolveMode(hash: string, fallback: LessonMode = 'verb-image'): LessonMode {
  return MODES.find(mode => hash === `#/${mode.id}`)?.id ?? fallback;
}
export function modeHref(mode: LessonMode): string { return `#/${mode}`; }
/** Only a lesson URL opens practice; empty and unknown routes show the catalog. */
export function resolveLessonRoute(hash: string): LessonMode | null {
  return MODES.find(mode => hash === modeHref(mode.id))?.id ?? null;
}
