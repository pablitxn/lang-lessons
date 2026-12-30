import { parseConversationResult, type ConversationRequest } from '../../foundation/conversation';
import { readBoundedJsonResponse } from '../../platform/bounded-json';
import { postLessonJson } from '../../platform/lesson-post';

export async function consultCoach(request: ConversationRequest, signal: AbortSignal) {
  const response = await postLessonJson('conversation', request, AbortSignal.any([signal, AbortSignal.timeout(24_000)]));
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('Conversation unavailable.');
  }
  const parsed = parseConversationResult(await readBoundedJsonResponse(response), request);
  if (!parsed) throw new Error('Invalid response.');
  return parsed;
}
