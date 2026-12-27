import { isDeepStrictEqual } from 'node:util';
import { ALL_SENTENCES, ALL_VERBS, findVerbPhoto } from '../src/content';
import { requiredObligations, type LearningLanguage } from '../src/contracts';
import { compactLessonRequest, contextLanguage, lessonReference, lessonResponse, type LessonTask, type LessonTurn } from '../src/voice/lesson-request';
import { explanationAssessment } from './oral-assessment';

const sentences = new Map(ALL_SENTENCES.map(entry => [entry.id, entry]));
const verbs = new Map<string, typeof ALL_VERBS[number]>(ALL_VERBS.map(entry => [entry.id, entry]));
const text = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length <= limit && !!value.trim();

function resolveTask({ lessonId, mode, stage, photo }: Record<string, unknown>): LessonTask | undefined {
  if (typeof lessonId !== 'string') return;
  if (mode === 'sentence') {
    const sentence = sentences.get(lessonId);
    if (sentence && (stage === 'translation' || stage === 'explanation' || stage === 'complete')) {
      return { mode, sentence, stage };
    }
    return;
  }
  const verb = verbs.get(lessonId);
  if (!verb) return;
  if (mode === 'verb-visible') return { mode, verb };
  if (mode !== 'verb-image' || typeof photo !== 'string') return;
  // An exercise can use a different picture of the same verb. Resolve its
  // reviewed cue locally, never a URL or description supplied by the learner.
  const image = findVerbPhoto(verb.id, photo);
  if (image) return { mode, verb: { ...verb, image } };
}

/** Accept a curriculum selector only. Never copy client text into startup instructions. */
export function resolveLiveLesson(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const task = resolveTask(value as Record<string, unknown>);
  return task && isDeepStrictEqual(lessonReference(task), value) ? task : undefined;
}

/** Reconstruct detailed out-of-band turns. A compact request can select the
 * current exercise, but never provide the rubric, tool, or provider settings. */
export function lessonRequest(message: Record<string, unknown>, language?: LearningLanguage) {
  const { requestId, kind, previousCoachLine, acceptedTranslation } = message;
  if (message.type !== 'lesson.request' || typeof requestId !== 'string' || !/^r[1-9]\d{0,8}$/.test(requestId)) return;
  const task = resolveTask(message);
  if (!task || (language && contextLanguage(task) !== language)) return;
  if (previousCoachLine !== undefined && !text(previousCoachLine, 600)) return;
  if (acceptedTranslation !== undefined
    && (task.mode !== 'sentence' || task.stage === 'translation' || !text(acceptedTranslation, 4000))) return;
  const common = { requestId, ...(previousCoachLine && { previousCoachLine }), ...(acceptedTranslation && { acceptedTranslation }) };
  const allowed: readonly string[] = task.mode !== 'sentence' ? requiredObligations(task.mode, task.verb.language)
    : task.stage === 'translation' ? ['translation'] : task.stage === 'explanation' ? ['tense', 'structure', 'meaning-fit'] : [];
  let turn: LessonTurn;
  if (kind === 'assessment') {
    const { itemId, targets = [] } = message;
    if (typeof itemId !== 'string' || !/^[a-zA-Z0-9_-]{1,200}$/.test(itemId)
      || !Array.isArray(targets) || targets.length > 7 || new Set(targets).size !== targets.length
      || !targets.every(key => typeof key === 'string' && key !== 'translation' && !key.startsWith('spelling:') && allowed.includes(key))) return;
    turn = { ...common, kind, itemId, ...(targets.length && { targets }) };
  } else if (kind === 'hint') {
    const { target, level } = message;
    if (typeof target !== 'string' || !allowed.includes(target) || (level !== 1 && level !== 2 && level !== 3)) return;
    turn = { ...common, kind, target, level };
  } else if (kind === 'question' && text(message.text, 4000)) {
    turn = { ...common, kind, text: message.text };
  } else return;
  if (!isDeepStrictEqual(message, compactLessonRequest(task, turn))) return;
  if (task.mode === 'sentence' && task.stage === 'explanation' && turn.kind === 'assessment'
    && turn.targets?.length && turn.acceptedTranslation) {
    return explanationAssessment(task.sentence, requestId, turn.itemId, turn.targets, turn.acceptedTranslation, turn.previousCoachLine);
  }
  const command = lessonResponse(task, turn);
  if (command.response.instructions.length > 20000) return;
  return { requestId, audioId: turn.kind === 'assessment' ? turn.itemId : undefined, command };
}
