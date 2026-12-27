import type { LearningLanguage } from '../contracts';

/** Personal self-assessment, independent of spelling and oral evidence. */
export const verbLevels = ['learn', 'review', 'known'] as const;
export type VerbLevel = typeof verbLevels[number];
export type VerbFilter = VerbLevel | 'unrated';
export interface VerbRating {
  verbId: string;
  level: VerbLevel | null;
  revision: number;
}
export interface VerbRatings {
  totals: Record<LearningLanguage, number>;
  items: VerbRating[];
}
export function isVerbLevel(value: unknown): value is VerbLevel | null {
  return value === null || verbLevels.some(level => level === value);
}
