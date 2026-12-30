import type { LearningLanguage } from '../contracts';
import type { Callback } from '../content/conversations';
import type { Activity } from '../content/conversations/types';

export const maxTurns = 24;
export const answerLimit = 800;
export interface Exchange { prompt: string; answer: string }
export interface ConversationRequest {
  language: LearningLanguage;
  activity: Activity;
  episode: string;
  variant: number;
  history: Exchange[];
  kind: 'reply' | 'review';
  callback?: Callback;
}
export interface Review {
  quote: string;
  alternative: string;
  strength: string;
  coaching: string;
  nuance: string;
}
export interface Reply { line: string; tip?: string }
export function turnAdvice(activity: Activity) {
  return activity === 'story' || activity === 'debate' || activity === 'mystery' || activity === 'deal';
}

export function exactObject(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && keys.length === Object.keys(value).length && keys.every(key => Object.hasOwn(value, key));
}

export function validText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= limit
    && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value);
}

/** A review may quote only an actual learner excerpt. Neither response grants credit. */
export function parseConversationResult(value: unknown, request: ConversationRequest): Review | Reply | undefined {
  if (request.kind === 'reply') {
    const advice = turnAdvice(request.activity);
    if (!exactObject(value, advice ? ['line', 'tip'] : ['line']) || !validText(value.line, 480)) return;
    const line = value.line.trim();
    if (request.history.some(item => item.prompt.trim() === line)) return;
    if (!advice) return { line };
    if (validText(value.tip, 250)) return { line, tip: value.tip };
  }
  if (!exactObject(value, ['quote', 'alternative', 'strength', 'coaching', 'nuance'])) return;
  const { quote, alternative, strength, coaching, nuance } = value;
  if (!validText(quote, 240) || !request.history.some(turn => turn.answer.includes(quote))
    || !validText(alternative, 320) || alternative.trim() === quote.trim()
    || !validText(strength, 300) || !validText(coaching, 350) || !validText(nuance, 300)) return;
  return { quote, alternative, strength, coaching, nuance };
}
