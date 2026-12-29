import { useEffect, useRef, useState } from 'react';
import { copyFor } from '../../ui/course-copy';
import { MAX_WRITTEN_COACHING_LENGTH, parseWrittenCoachingFeedback, type ExerciseIdentity, type LearningLanguage, type WrittenCoachingFeedback } from '../../contracts';

type WritingState = { status: 'idle' } | { status: 'pending'; draft: string }
  | { status: 'ready'; draft: string; feedback: WrittenCoachingFeedback }
  | { status: 'error'; message: string };

function messageFor(status: number, language: LearningLanguage) {
  const text = copyFor(language);
  if (status === 429) return text('Esperá un momento antes de pedir otra corrección.', 'Patiente un instant avant de demander une autre correction.', 'Aguarde um momento antes de pedir outra correção.');
  if (status === 401 || status === 403) return text('La práctica ya no está disponible en esta sesión. Volvé a abrir el ejercicio para continuar.', 'Cet exercice n’est plus actif. Rouvre-le pour continuer.', 'Este exercício não está mais ativo. Abra novamente para continuar.');
  return text('No se pudo corregir la frase. Tu texto sigue acá; podés volver a intentarlo.', 'Impossible de corriger la phrase. Ton texte est conservé. Tu peux réessayer.', 'Não foi possível corrigir a frase. Seu texto foi preservado. Você pode tentar novamente.');
}

/** One explicit request per draft. Changing the draft invalidates even uncancellable responses. */
export function useWrittenCoaching(endpoint: '/api/realtime/verb-writing' | '/api/realtime/sentence-rewrite', context: { identity: ExerciseIdentity; verbId?: string; sentenceId?: string }, language: LearningLanguage) {
  const { identity } = context;
  const [state, setState] = useState<WritingState>({ status: 'idle' });
  const request = useRef<AbortController | undefined>(undefined);
  const revision = useRef(0);
  const cache = useRef(new Map<string, WrittenCoachingFeedback>());

  function cancel() {
    revision.current++;
    request.current?.abort();
    request.current = undefined;
  }

  useEffect(() => () => cancel(), []);

  function reset() {
    cancel();
    setState({ status: 'idle' });
  }

  async function submit(draft: string) {
    if (request.current || !draft.trim() || draft.length > MAX_WRITTEN_COACHING_LENGTH) return;
    const cached = cache.current.get(draft);
    if (cached) { setState({ status: 'ready', draft, feedback: cached }); return; }
    const controller = new AbortController();
    const currentRevision = ++revision.current;
    request.current = controller;
    setState({ status: 'pending', draft });
    const payload = { identity: { sessionId: identity.sessionId, exerciseId: identity.exerciseId, generation: identity.generation }, ...(context.verbId ? { verbId: context.verbId } : { sentenceId: context.sentenceId }), draft };
    let failure = messageFor(0, language);
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        body: JSON.stringify(payload),
      });
      if (!response.ok) { failure = messageFor(response.status, language); throw new Error('Written coaching unavailable'); }
      const feedback = parseWrittenCoachingFeedback(await response.json());
      if (!feedback || endpoint === '/api/realtime/sentence-rewrite' && feedback.status === 'off-topic'
        || feedback.status === 'needs-revision' && feedback.correctedSentence!.normalize('NFC').trim() === draft.normalize('NFC').trim()) {
        throw new Error('Invalid written coaching');
      }
      if (controller.signal.aborted || currentRevision !== revision.current) return;
      cache.current.set(draft, feedback);
      if (cache.current.size > 12) cache.current.delete(cache.current.keys().next().value!);
      setState({ status: 'ready', draft, feedback });
    } catch {
      if (!controller.signal.aborted && currentRevision === revision.current) setState({ status: 'error', message: failure });
    } finally {
      if (request.current === controller) request.current = undefined;
    }
  }

  return { state, reset, submit };
}
