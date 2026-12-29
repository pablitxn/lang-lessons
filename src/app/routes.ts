import { supportsSituations, type LearningLanguage, type LessonMode } from '../contracts';

export const MODES = [
  { id: 'verb-image', title: 'Picture practice', short: 'Picture', description: 'Spot the action and write all three verb forms.', editableForms: 3 },
  { id: 'verb-visible', title: 'Verb practice', short: 'Verb', description: 'Fill in the past tense and past participle.', editableForms: 2 },
  { id: 'sentence', title: 'Sentence practice', short: 'Sentence', description: 'Translate from Spanish and identify the tense.', editableForms: 0 },
] as const;
const conversationModes = [...MODES, { id: 'situations', title: 'Situations', short: 'Situations', description: 'Practise real-life conversations.', editableForms: 0 }] as const;
export function lessonModes(language: LearningLanguage) { return supportsSituations(language) ? conversationModes : MODES; }

export const frenchLessons = {
  'verb-image': { title: 'Images', description: 'Repère l’action et écris les trois formes du verbe.' },
  'verb-visible': { title: 'Verbes', description: 'Conjugue le verbe au présent et au participe passé.' },
  sentence: { title: 'Phrases', description: 'Traduis de l’espagnol et identifie le temps du verbe.' },
  situations: { title: 'Situations', description: 'Joue une scène du quotidien à l’oral ou à l’écrit.' },
} satisfies Record<LessonMode, { title: string; description: string }>;

export const portugueseLessons = {
  'verb-image': { title: 'Imagens', description: 'Observe a cena e escreva as três formas do verbo.' },
  'verb-visible': { title: 'Verbos', description: 'Complete o presente de “eu” e o particípio.' },
  sentence: { title: 'Frases', description: 'Traduza do espanhol e identifique o tempo verbal.' },
  situations: { title: 'Situações', description: 'Participe de conversas do dia a dia falando ou escrevendo.' },
} satisfies typeof frenchLessons;

export function resolveMode(hash: string, fallback: LessonMode = 'verb-image', language: LearningLanguage = 'en'): LessonMode {
  return resolveLessonRoute(hash, language) ?? fallback;
}
export function modeHref(mode: LessonMode): string { return `#/${mode}`; }
/** Only a lesson URL opens practice; empty and unknown routes show the catalog. */
export function resolveLessonRoute(hash: string, language: LearningLanguage = 'en'): LessonMode | null {
  return lessonModes(language).find(mode => hash === modeHref(mode.id))?.id ?? null;
}
