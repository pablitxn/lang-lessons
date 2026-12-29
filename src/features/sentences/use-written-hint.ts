import { useEffect, useRef, useState } from 'react';
import { portugueseGuidance } from '../../content/translation-hints-pt';
import { parseWrittenTranslationReview, type ExerciseIdentity, type LearningLanguage, type WrittenTranslationReview } from '../../contracts';
import { translationGuidance } from '../../content/translation-hints-fr';
import type { WrittenComparisonResult } from './written-comparison';

export interface WrittenHintState { key: string; status: 'loading' | 'ready' | 'unavailable'; text: string; review?: WrittenTranslationReview; retry?: () => void }

/** Only fixed messages are displayed; provider and broker error text stays untrusted. */
export function sentenceHintFailureMessage(status: number, reason?: unknown, language: LearningLanguage = 'en'): string {
  if (language === 'pt') {
    if (status === 401 || status === 403) return 'Este exercício não está mais ativo. Abra a lição de novo para pedir uma dica.';
    if (status === 429) return 'Muitos pedidos de dicas. Aguarde um minuto e tente novamente.';
    if (status === 408 || status === 504) return 'O tempo de resposta se esgotou. Tente novamente.';
    if (status === 503 && reason === 'not-configured') return 'O serviço de dicas precisa ser configurado. Avise a administração.';
    if (status === 502 && reason === 'invalid-response') return 'Não foi possível gerar uma dica válida. Tente novamente.';
    if ([400, 405, 413, 415].includes(status)) return 'Não foi possível pedir uma dica para este texto. Confira a frase e tente de novo.';
    if (status === 0) return 'Não foi possível acessar as dicas. Confira a conexão e tente de novo.';
    return 'O serviço de dicas está indisponível. Tente de novo em instantes.';
  }
  if (language === 'fr') {
    if (status === 401 || status === 403) return 'Cet exercice n’est plus actif. Rouvre la leçon pour demander un indice.';
    if (status === 429) return 'Trop de demandes d’indices. Attends une minute et réessaie.';
    if (status === 408 || status === 504) return 'Le délai de réponse est dépassé. Tu peux réessayer.';
    if (status === 503 && reason === 'not-configured') return 'Le service d’indices doit être configuré. Préviens la personne qui gère l’application.';
    if (status === 502 && reason === 'invalid-response') return 'Impossible de générer un indice valide. Tu peux réessayer.';
    if ([400, 405, 413, 415].includes(status)) return 'Impossible de demander un indice pour ce texte. Vérifie ta phrase et réessaie.';
    if (status === 0) return 'Impossible de joindre le service d’indices. Vérifie ta connexion et réessaie.';
    return 'Le service d’indices est indisponible pour le moment. Tu peux réessayer.';
  }
  if (status === 401 || status === 403) return 'Esta práctica ya no está activa. Volvé a abrir Sentence para pedir una pista.';
  if (status === 429) return 'Hay muchas solicitudes de pistas. Esperá un minuto y volvé a intentarlo.';
  if (status === 408 || status === 504) return 'La pista tardó demasiado. Podés volver a intentarlo.';
  if (status === 503 && reason === 'not-configured') return 'El servicio de pistas necesita configuración. Avisale a quien administra la aplicación.';
  if (status === 502 && reason === 'invalid-response') return 'No se pudo generar una pista válida. Podés volver a intentarlo.';
  if ([400, 405, 413, 415].includes(status)) return 'No se pudo pedir la pista para este texto. Revisá la frase y volvé a intentarlo.';
  if (status === 0) return 'No se pudo conectar con el servicio de pistas. Revisá tu conexión y volvé a intentarlo.';
  return 'El servicio de pistas no está disponible ahora. Podés volver a intentarlo.';
}

async function boundedJson(response: Response, signal: AbortSignal): Promise<unknown> {
  if (!response.body) throw new Error('Missing hint response');
  const maximum = 8192;
  if (Number(response.headers.get('content-length') ?? 0) > maximum) {
    void response.body.cancel().catch(() => {}); throw new Error('Oversized hint response');
  }
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let length = 0;
  const aborted = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', aborted, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      length += value.byteLength;
      if (length > maximum) { void reader.cancel().catch(() => {}); throw new Error('Oversized hint response'); }
      chunks.push(value);
    }
  } finally { signal.removeEventListener('abort', aborted); reader.releaseLock(); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

interface SentenceHelpRequest {
  sentenceId: string;
  draft: string;
  sessionId?: string | undefined;
  exampleFor?: { start: number; end: number };
}

/** Both actions share the same deadline, response bound and sanitized failures. */
export async function requestSentenceHelp<T>(request: SentenceHelpRequest, language: LearningLanguage,
  cancel: AbortSignal, parse: (data: unknown) => T | null): Promise<{ data: T } | { error: string }> {
  const deadline = AbortSignal.timeout(16000);
  const signal = AbortSignal.any([cancel, deadline]);
  let failure = sentenceHintFailureMessage(0, undefined, language);
  try {
    const response = await fetch('/api/realtime/sentence-hint', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      signal, body: JSON.stringify({ ...request, helpEnabled: true }),
    });
    if (!response.ok) {
      let reason: unknown;
      try {
        const error = await boundedJson(response, signal);
        if (error && typeof error === 'object' && 'reason' in error) reason = error.reason;
      } catch { /* Status alone still identifies authorization, rate and timeout failures. */ }
      return { error: sentenceHintFailureMessage(response.status, reason, language) };
    }
    failure = sentenceHintFailureMessage(502, 'invalid-response', language);
    const data = parse(await boundedJson(response, signal));
    signal.throwIfAborted();
    return data ? { data } : { error: failure };
  } catch {
    return { error: deadline.aborted ? sentenceHintFailureMessage(504, undefined, language) : failure };
  }
}

/** Comparison is already debounced by the field; edits invalidate it immediately. */
export function useWrittenHint(sentenceId: string | undefined, result: WrittenComparisonResult | undefined, enabled: boolean, sessionId?: string, identity?: ExerciseIdentity, language: LearningLanguage = 'en'): WrittenHintState | undefined {
  const draft = result?.status === 'different' && !result.missingQuestionMark ? result.submittedText : '';
  const key = enabled && sentenceId && draft.trim() ? JSON.stringify([sessionId, identity?.exerciseId, identity?.generation, language, sentenceId, draft]) : '';
  const [state, setState] = useState<WrittenHintState & { attempt: number }>();
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<string, WrittenTranslationReview>());
  useEffect(() => {
    if (!key || !sentenceId) { setState(undefined); return; }
    const cached = cache.current.get(key);
    if (cached) { setState({ key, attempt, status: 'ready', text: reviewHint(cached, language), review: cached }); return; }
    const controller = new AbortController();
    void requestSentenceHelp({ sentenceId, draft, sessionId }, language, controller.signal,
      data => parseWrittenTranslationReview(data, draft, language)).then(response => {
        if (controller.signal.aborted) return;
        if ('error' in response) {
          setState({ key, attempt, status: 'unavailable', text: response.error });
          return;
        }
        const review = response.data;
        cache.current.set(key, review);
        if (cache.current.size > 20) cache.current.delete(cache.current.keys().next().value!);
        setState({ key, attempt, status: 'ready', text: reviewHint(review, language), review });
      });
    return () => controller.abort();
  }, [key, sentenceId, draft, sessionId, language, attempt]);
  if (!key) return undefined;
  // Retire the failed attempt during render, before a second Enter can repeat it.
  if (state?.key !== key || state.attempt !== attempt) return { key, status: 'loading', text: '' };
  return state.status === 'unavailable' ? { ...state, retry: () => setAttempt(attempt + 1) } : state;
}

export function acceptedTranslationHint(language: LearningLanguage) {
  return language === 'pt' ? portugueseGuidance.accepted : language === 'fr' ? translationGuidance.accepted
    : 'Tu traducción es válida. Ahora podés identificar su tiempo verbal.';
}

function reviewHint(review: WrittenTranslationReview, language: LearningLanguage): string {
  return review.status === 'accepted' ? acceptedTranslationHint(language)
    : review.status === 'needs-revision' ? review.issues[0]!.hint : review.hint;
}
