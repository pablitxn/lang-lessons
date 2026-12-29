/** EN-D12: this union is the inventory boundary, not an expandable suggestion. */
export const VERB_IDS = [
  'be', 'beat', 'become', 'begin', 'bend', 'bet', 'bite', 'bleed', 'blow',
  'break', 'bring', 'build', 'burn', 'burst', 'buy', 'catch', 'choose', 'come',
  'cost', 'cut', 'deal', 'dig', 'do', 'draw', 'dream',
] as const;
export type EnglishVerbId = (typeof VERB_IDS)[number];
export type VerbId = EnglishVerbId | `fr-${string}` | `pt-${string}`;
export const LEARNING_LANGUAGES = ['en', 'fr', 'pt'] as const;
export type LearningLanguage = (typeof LEARNING_LANGUAGES)[number];
export const languageNames = { en: 'English', fr: 'French', pt: 'Brazilian Portuguese' } as const;
export const languageTags = { en: 'en', fr: 'fr', pt: 'pt-BR' } as const;
export function isLearningLanguage(value: unknown): value is LearningLanguage {
  return LEARNING_LANGUAGES.some(language => language === value);
}
export function contentLanguage(id: string): LearningLanguage {
  return id.startsWith('pt-') ? 'pt' : id.startsWith('fr-') ? 'fr' : 'en';
}
export function supportsSituations(language: LearningLanguage): language is 'fr' | 'pt' {
  return language === 'fr' || language === 'pt';
}
export const VERB_FORMS = ['base', 'past', 'participle'] as const;
export type VerbForm = (typeof VERB_FORMS)[number];
const infinitiveForms = ['infinitive', 'present', 'participle'] as const;
export const FRENCH_VERB_FORMS = infinitiveForms;
export const PORTUGUESE_VERB_FORMS = infinitiveForms;
export const verbFormsForLanguage = (language: LearningLanguage = 'en') => language === 'en' ? VERB_FORMS : infinitiveForms;
export type FrenchVerbForm = (typeof FRENCH_VERB_FORMS)[number];
export type PracticeVerbForm = VerbForm | FrenchVerbForm;
export type VerbDrafts = Partial<Record<PracticeVerbForm, string>>;
export type VerbMode = 'verb-image' | 'verb-visible';
export type LessonMode = VerbMode | 'sentence' | 'situations';

export function isLessonMode(mode: unknown, language: LearningLanguage = 'en'): mode is LessonMode {
  return mode === 'verb-image' || mode === 'verb-visible' || mode === 'sentence' || (mode === 'situations' && supportsSituations(language));
}
export const PRESENT_TENSES = [
  'present-simple', 'present-continuous', 'present-perfect', 'present-perfect-continuous',
] as const;
export type PresentTense = (typeof PRESENT_TENSES)[number];
export const PAST_TENSES = ['past-simple', 'past-continuous', 'past-perfect', 'past-perfect-continuous'] as const;
/** Future constructions are learning categories, including the going-to periphrasis. */
export const FUTURE_TENSES = ['future-simple', 'future-going-to', 'future-continuous', 'future-perfect', 'future-perfect-continuous'] as const;
export const ENGLISH_TENSES = [...PRESENT_TENSES, ...PAST_TENSES, ...FUTURE_TENSES] as const;
export const FRENCH_TENSES = ['fr-present', 'fr-passe-compose', 'fr-imparfait', 'fr-futur-proche', 'fr-futur-simple', 'fr-conditionnel-present', 'fr-passe-recent', 'fr-plus-que-parfait', 'fr-futur-anterieur'] as const;
export const PORTUGUESE_TENSES = [
  'pt-presente', 'pt-progressivo', 'pt-perfeito', 'pt-imperfeito', 'pt-recente', 'pt-mais-que-perfeito',
  'pt-futuro-proximo', 'pt-futuro', 'pt-futuro-composto', 'pt-condicional',
  'pt-subjuntivo-presente', 'pt-subjuntivo-imperfeito', 'pt-subjuntivo-futuro',
] as const;
export type PortugueseTense = (typeof PORTUGUESE_TENSES)[number];
export const TENSES = [...ENGLISH_TENSES, ...FRENCH_TENSES, ...PORTUGUESE_TENSES] as const;
const tenses = { en: ENGLISH_TENSES, fr: FRENCH_TENSES, pt: PORTUGUESE_TENSES };
export function tensesForLanguage(language: LearningLanguage = 'en') { return tenses[language]; }
export type Tense = (typeof TENSES)[number];
export type SentenceTenseSelection = 'all' | Tense;
/** Independently selectable dimensions; numbers are local defaults, not CEFR claims. */
export interface Difficulty { grammar: 1 | 2 | 3; vocabulary: 1 | 2 | 3 }

export interface FormGuidance {
  accepted: readonly string[];
  ipa: string;
  spanishSoundGuide: string;
}
interface VerbEntryCommon {
  id: VerbId;
  spanishMeanings: readonly string[];
  image: { src: string; alt: string; attribution: string };
  /** Additional contextual teaching examples, not required learner scripts. */
  tenseExamples?: readonly { tense: Tense; family?: PracticeVerbForm; text: string; translation?: string; explanation: string }[];
  notes: readonly string[];
}
export interface EnglishVerbEntry extends VerbEntryCommon {
  language?: 'en';
  id: EnglishVerbId;
  forms: Readonly<Record<VerbForm, FormGuidance>>;
  examples: Readonly<Record<VerbForm, readonly string[]>>;
}
interface InfinitiveVerbEntry extends VerbEntryCommon {
  lemma: string;
  forms: Readonly<Record<typeof infinitiveForms[number], FormGuidance>>;
  examples: Readonly<Record<typeof infinitiveForms[number], readonly string[]>>;
  presentConjugation: readonly { pronoun: string; form: string }[];
}
export interface FrenchVerbEntry extends InfinitiveVerbEntry {
  language: 'fr';
  id: `fr-${string}`;
  auxiliary: 'avoir' | 'être' | 'avoir / être';
}
export interface PortugueseVerbEntry extends InfinitiveVerbEntry {
  language: 'pt';
  id: `pt-${string}`;
  auxiliary: 'ter';
  definition: string;
}
export type VerbEntry = EnglishVerbEntry | FrenchVerbEntry | PortugueseVerbEntry;
export function getVerbForms(verb: VerbEntry): readonly PracticeVerbForm[] { return verbFormsForLanguage(verb.language); }
export function getFormGuidance(verb: VerbEntry, form: PracticeVerbForm): FormGuidance | undefined {
  return (verb.forms as Partial<Record<PracticeVerbForm, FormGuidance>>)[form];
}
export function getFormExamples(verb: VerbEntry, form: PracticeVerbForm): readonly string[] {
  return (verb.examples as Partial<Record<PracticeVerbForm, readonly string[]>>)[form] ?? [];
}
export function getLanguage(context: ExerciseContext): LearningLanguage { return (context.mode === 'sentence' ? context.sentence.language : context.verb.language) ?? 'en'; }
export interface TranslationAlternative {
  text: string;
  tense: Tense;
  explanation: string;
}
export interface SentenceEntry {
  language?: LearningLanguage;
  id: string;
  spanish: string;
  difficulty: Difficulty;
  alternatives: readonly TranslationAlternative[];
  /** These are rubric seeds; live coaching generates gradual hints per attempt. */
  hintSeeds: readonly string[];
  explanationRubric: { structure: string; meaning: string; usage: string };
}
export interface ExerciseIdentity {
  sessionId: string;
  exerciseId: string;
  /** Increment when restarting/replacing an exercise, even for the same content ID. */
  generation: number;
}
export type ExerciseContext = ExerciseIdentity & { language?: LearningLanguage } & (
  | { mode: VerbMode; verb: VerbEntry }
  | { mode: 'sentence'; sentence: SentenceEntry; stage: SentenceStage }
);
export type SentenceStage = 'translation' | 'explanation' | 'complete';
