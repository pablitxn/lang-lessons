import type { LearningLanguage } from '../../contracts';
import type { copyFor } from '../../ui/course-copy';

export type Copy = ReturnType<typeof copyFor>;
export const levels = [
  ['story', 'listen', 'taboo', 'minute'],
  ['debate', 'register', 'mystery', 'deal'],
  ['dinner', 'podcast', 'subtext', 'twist'],
] as const;
export type Activity = typeof levels[number][number];
export type Role = 'Emma' | 'James' | 'Sophie' | 'Alex';
export type Line = readonly [speaker: Role, text: string];
export type Trio = readonly [string, string, string];
export interface WordCard {
  word: string;
  forbidden: Trio;
  // Each group contains alternative words for one distinct clue.
  clues: string[][];
}
export interface Episode {
  id: string;
  title: string;
  mission: string;
  opening?: Line[];
  turns: Line[];
  hint: string;
  example: string;
  takeaway: string;
  photos?: Trio;
  word?: WordCard;
  versions?: string[];
  // Same opening, different intentions. Only show the explanation in review.
  intentions?: { turns: Line[]; takeaway: string }[];
}
export interface Exercise {
  title: string;
  description: string;
  episodes: Episode[];
}
export interface Course {
  language: LearningLanguage;
  exercises: Record<Activity, Exercise>;
}
export type Suite<N extends 0 | 1 | 2> = Record<typeof levels[N][number], Exercise>;

export function variation(episode: Episode, variant: number): Episode {
  const change = variant > 0 ? episode.intentions?.[variant - 1] : undefined;
  if (!change) return episode;
  return { ...episode, turns: [episode.turns[0]!, ...change.turns], takeaway: change.takeaway };
}
