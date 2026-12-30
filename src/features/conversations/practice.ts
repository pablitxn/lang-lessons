import { callbackLine, type Callback } from '../../content/conversations';
import { levels, type Activity, type Copy, type Course, type Episode, type WordCard } from '../../content/conversations/types';
import type { StoragePort } from '../../platform/settings-store';

export function pick<T>(items: readonly T[], previous?: T, random = Math.random): T {
  const choices = items.length > 1 ? items.filter(item => item !== previous) : items;
  return choices[Math.floor(random() * choices.length)]!;
}

export function variantFor(scene: Episode, previous?: number, random = Math.random) {
  return pick(Array.from({ length: 1 + (scene.intentions?.length ?? 0) }, (_, i) => i), previous, random);
}

function normalize(word: string) {
  return word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function tokens(text: string) {
  return new Set(normalize(text).match(/\p{L}+/gu));
}

// Irregular plurals in the current decks, after accent folding.
const plurals = new Map([
  ['library', 'libraries'], ['beach', 'beaches'], ['aviao', 'avioes'], ['viagem', 'viagens'], ['sol', 'sois'],
]);

export function bannedWord(card: WordCard, text: string) {
  const words = tokens(text);
  return [card.word, ...card.forbidden].find(word => {
    const base = normalize(word);
    return words.has(base) || words.has(plurals.get(base) ?? base + 's');
  });
}

export function guessed(card: WordCard, answers: string[]) {
  const words = tokens(answers.join(' '));
  return card.clues.filter(group => group.some(word => words.has(normalize(word)))).length >= 2;
}

export type Mark = 'again' | 'practiced';
export interface Practice {
  marks: Record<string, Mark>;
  callback?: Callback;
}

export function practiceKey(course: Course, userId: string | undefined) {
  return `lang-lessons.conversations.v1:${course.language}:${userId ?? 'local'}`;
}

export function readPractice(storage: StoragePort | undefined, key: string, course: Course): Practice {
  const result: Practice = { marks: {} };
  try {
    const raw = storage?.getItem(key);
    if (!raw || raw.length > 8192) return result;
    const value = JSON.parse(raw);
    for (const exercise of Object.values(course.exercises)) {
      for (const { id } of exercise.episodes) {
        const mark = value?.marks?.[id];
        if (mark === 'practiced' || mark === 'again') result.marks[id] = mark;
      }
    }
    const saved = value?.callback;
    if (saved && callbackLine(course, saved)) result.callback = { topic: saved.topic, friend: saved.friend };
  } catch { /* Storage is optional. Leave the session usable. */ }
  return result;
}

export function startingEpisode(course: Course, activity: Activity, practice: Practice) {
  const scenes = course.exercises[activity].episodes;
  const untried = scenes.filter(scene => !practice.marks[scene.id]);
  return scenes.find(scene => practice.marks[scene.id] === 'again')
    ?? (activity === 'minute' && untried.length ? pick(untried) : untried[0]) ?? pick(scenes);
}

export function tierCopy(index: number, t: Copy) {
  return [
    { name: t('Intermediate', 'Intermédiaire', 'Intermediário'), range: 'B1–B2', time: '3–5' },
    { name: t('Advanced', 'Avancé', 'Avançado'), range: 'B2–C1', time: '5–10' },
    { name: t('Very advanced', 'Très avancé', 'Muito avançado'), range: 'C1–C2', time: '10–20' },
  ][index]!;
}

export function levelOf(activity: Activity) {
  return levels.findIndex(group => group.some(id => id === activity));
}
