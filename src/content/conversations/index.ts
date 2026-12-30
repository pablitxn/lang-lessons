import type { LearningLanguage } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { intermediate } from './intermediate';
import { advanced } from './advanced';
import { immersion } from './immersion';
import { levels, variation, type Activity, type Course, type Episode, type Line, type Role } from './types';

export function conversationCourse(language: LearningLanguage): Course {
  const t = copyFor(language);
  return { language, exercises: { ...intermediate(t), ...advanced(t), ...immersion(t) } };
}

export function immersive(activity: Activity) {
  return levels[2].some(id => id === activity);
}
export function canImprovise(activity: Activity) {
  return immersive(activity) || activity === 'debate' || activity === 'deal' || activity === 'mystery' || activity === 'story';
}
export const companions = ['Emma', 'James', 'Sophie'] as const;
export type Companion = typeof companions[number];
export interface Callback { topic: string; friend: Companion }

export function callbackLine(course: Course, saved: Callback): Line | undefined {
  const topic = levels[2].flatMap(id => course.exercises[id].episodes).find(scene => scene.id === saved.topic);
  if (!topic || !companions.some(name => name === saved.friend)) return;
  const t = copyFor(course.language);
  const title = topic.title;
  const lines = {
    Emma: t(`I’ve missed our chats since “${title}”. Let’s pick up where we left off.`,
      `Nos discussions me manquaient depuis « ${title} ». Ça fait plaisir de te revoir.`,
      `Senti falta dos nossos papos desde “${title}”. Que bom te ver de novo.`),
    James: t(`Remember our debate, “${title}”? I’m ready for round two.`,
      `Tu te souviens de notre débat « ${title} » ? Je suis prêt pour la deuxième manche.`,
      `Lembra do nosso debate “${title}”? Tô pronto pra segunda rodada.`),
    Sophie: t(`I’ve been thinking about our last chat, “${title}”. I’m glad we have time to talk again.`,
      `Je repensais à notre discussion « ${title} ». Je suis contente qu’on puisse reparler.`,
      `Estava pensando na nossa conversa “${title}”. Que bom que a gente tem mais tempo pra conversar.`),
  };
  return [saved.friend, lines[saved.friend]];
}

export function sceneFor(course: Course, activity: Activity, id: string, variant: number): Episode | undefined {
  const episode = course.exercises[activity].episodes.find(scene => scene.id === id);
  if (!episode || !Number.isInteger(variant) || variant < 0 || variant > (episode.intentions?.length ?? 0)) return;
  return variation(episode, variant);
}

/** The authored exchange plans the speaker. Only the server can improvise their words. */
export function speakerAt(episode: Episode, turn: number): Role {
  return episode.turns[turn % episode.turns.length]![0];
}

export function *conversationReadings(course: Course) {
  for (const activity of levels.flat()) {
    for (const scene of course.exercises[activity].episodes) {
      for (const [, text] of [...(scene.opening ?? []), ...scene.turns]) yield text;
      for (const option of scene.intentions ?? []) for (const [, text] of option.turns) yield text;
      if (immersive(activity)) for (const friend of companions) yield callbackLine(course, { topic: scene.id, friend })![1];
    }
  }
}
