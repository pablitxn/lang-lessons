import type { Tense } from '../../contracts';

export interface LessonArticle {
  summary: string;
  photo: string;
  scene: string;
  focus: string;
  translation: string;
  explanation: string;
  formula: readonly [role: string, phrase: string, resourceId?: string][];
  timeline: string;
  usage: string;
  examples: readonly [example: string, translation: string, note: string][];
  contrast: { id: Tense; example: string; focus: string; translation: string; why: string };
  mistake: [incorrect: string, corrected: string, reason: string];
  quiz: {
    prompt: string;
    options: [string, string, string];
    correct: 0 | 1 | 2;
    why: string;
  };
}

export interface Term {
  id: string;
  title: string;
  spanishTitle?: string;
  definition: string;
  example: string;
  focus: string;
  translation: string;
  tip: string;
  related: [Tense, Tense];
}
