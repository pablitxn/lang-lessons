import { scenes, followUps } from './situation-scenes';
import { portugueseScenes, portugueseFollowUps } from './situation-scenes-pt';

// Decision IDs are stable across courses. Lines and matching rules are course-specific.
export const situationCourses = {
  fr: { scenes, followUps },
  pt: { scenes: portugueseScenes, followUps: portugueseFollowUps },
};
