import { parseConversationResult, type ConversationRequest } from '../../foundation/conversation';
import { readBoundedJsonResponse } from '../../platform/bounded-json';

export async function consultCoach(request: ConversationRequest, signal: AbortSignal) {
  const response = await fetch('/api/realtime/conversation', {
    method: 'POST', credentials: 'same-origin', mode: 'same-origin', cache: 'no-store',
    body: JSON.stringify(request), headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(24_000)]),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('Conversation unavailable.');
  }
  const parsed = parseConversationResult(await readBoundedJsonResponse(response), request);
  if (!parsed) throw new Error('Invalid response.');
  return parsed;
}
