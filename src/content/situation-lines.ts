import { followUpSteps, situationIds, type FollowUpId, type SituationId, type SituationLanguage } from './situation-choices';
import { situationCourses } from './situation-course';

export interface SituationLine { scene: SituationId; text: string; language: SituationLanguage }

/** Enumerate only authored speech. Neither a draft nor a learner recording belongs in a voice request. */
function collectLines(language: SituationLanguage) {
  const { scenes, followUps } = situationCourses[language];
  const prefix = language === 'pt' ? 'pt-' : '';
  const lines = new Map<string, SituationLine>();
  for (const scene of situationIds) {
    const script = scenes[scene];
    const unique = new Set<string>();
    function visit(answers: string[]) {
      const turn = script.turns[answers.length];
      const line = turn?.line ?? script.closing;
      unique.add(typeof line === 'function' ? line(answers) : line);
      for (const choice of turn?.choices ?? []) visit([...answers, choice.id]);
    }
    visit([]);
    for (const id of Object.keys(followUps) as FollowUpId[]) {
      if (followUpSteps[id][0] === scene) unique.add(followUps[id].line);
    }
    let index = 0;
    for (const text of unique) lines.set(prefix + scene + '-' + ++index, { scene, text, language });
  }
  return lines;
}
export const situationLines: ReadonlyMap<string, SituationLine> = new Map([...collectLines('fr'), ...collectLines('pt')]);
