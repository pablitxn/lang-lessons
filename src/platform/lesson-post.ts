type LessonEndpoint = 'conversation' | 'read-aloud' | 'situation-speech';

export function postLessonJson(endpoint: LessonEndpoint, body: unknown, signal: AbortSignal) {
  // With no-referrer, WebKit can send Origin: null for a POST in same-origin mode.
  // Pin the destination to the page origin and reject redirects before sending any data elsewhere.
  return fetch(`${location.origin}/api/realtime/${endpoint}`, {
    method: 'POST', mode: 'cors', credentials: 'same-origin', redirect: 'error',
    cache: 'no-store', referrerPolicy: 'no-referrer', signal,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}
