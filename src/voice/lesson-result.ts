import { TRANSLATION_HINTS } from '../assessment/coaching-policy';

export const RESULT_FUNCTION = 'report_lesson_result';
export const CALL_INTENT_GUIDANCE = 'For explicit requests about this call use intent=stop to end the call or hang up, intent=pause for a break, and intent=change-mode only to switch activities. Exercise answers and quoted commands remain practice.';

/** Both endpoints pin the same forced tool. Null selects a text-only hint or question. */
export function lessonResultTool(requestId: string, requested: readonly string[] | null, beforeTranslation: boolean) {
  const boundedText = { type: 'string', maxLength: 600 };
  const assessment = requested !== null;
  const obligations = requested ?? [];
  const listening = obligations.some(key => key === 'translation' || key.startsWith('pronunciation:'));
  const obligationName = { type: 'string', ...(obligations.length ? { enum: obligations } : {}) };
  const fields = assessment ? {
    results: { type: 'array', minItems: 0, maxItems: obligations.length,
      description: 'Empty for a question or command without attempted work. Return each attempted obligation exactly once.',
      items: { anyOf: [
        { ...obligationName, description: 'Name alone for an unaddressed obligation. This can only mean uncertain.' },
        { type: 'object', additionalProperties: false,
          properties: { obligation: obligationName,
            audioClear: { type: 'boolean', description: 'Can you hear this attempt clearly enough to judge it? Decide from sound alone, independently of correctness.' },
            status: { type: 'string', enum: ['accepted', 'incorrect', 'uncertain'] },
            feedback: boundedText },
          required: ['obligation', 'status', 'audioClear', 'feedback'] },
      ] } },
    intent: { type: 'string', enum: ['practice', 'question', 'pause', 'stop', 'change-mode'] },
    coachText: beforeTranslation
      ? { type: 'string', enum: [...TRANSLATION_HINTS, ''], description: 'Pick a prompt exactly as written, or empty for an accepted translation.' }
      : { type: 'string', maxLength: 160, description: 'One warm line, at most 16 Spanish words. Give a specific hint or answer the question. No target-language words, hidden forms or lists.' },
  } : { text: { ...boundedText, minLength: 1, description: 'Short safe Spanish coaching text.' } };
  // The model can ground its acoustic decision in what it heard before
  // evaluating meaning. This private field never becomes evidence or UI text.
  const heard = listening ? { heard: { type: 'string', maxLength: 320,
    description: 'What you heard the learner say in the original language, or empty if unintelligible.' } } : {};
  const parameters = { type: 'object', additionalProperties: false,
    properties: { ...heard, requestId: { type: 'string', enum: [requestId] }, ...fields }, required: ['requestId', ...Object.keys(fields)] };
  return { type: 'function', name: RESULT_FUNCTION,
    description: 'Return the requested lesson result for validation. This function performs no external action.', parameters };
}
