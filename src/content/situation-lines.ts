import { followUpSteps, situationIds, type FollowUpId, type SituationId } from './situation-choices';
import { followUps, scenes } from './situation-scenes';

export interface SituationLine { scene: SituationId; text: string }

/** Enumerate only authored speech. Neither a draft nor a learner recording belongs in a voice request. */
function collectLines() {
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
    for (const text of unique) lines.set(scene + '-' + ++index, { scene, text });
  }
  return lines;
}
export const situationLines: ReadonlyMap<string, SituationLine> = collectLines();
