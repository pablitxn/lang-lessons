import { useEffect, useId, useRef, useSyncExternalStore, type RefObject } from 'react';
import type { SessionLifecycle } from './session-lifecycle';
import type { LearningLanguage } from '../contracts';
import { Notice } from '../ui/Notice';
import { Icon } from '../ui/Icon';
import { lessonError, lessonMessages } from './lesson-messages';

export function SessionExitDialog({ lifecycle, language = 'en', returnFocus, onRetry }: {
  lifecycle: SessionLifecycle; language?: LearningLanguage; returnFocus?: RefObject<HTMLButtonElement | null>; onRetry?: () => void;
}) {
  const text = lessonMessages[language];
  const state = useSyncExternalStore(lifecycle.subscribe, lifecycle.getSnapshot);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const retryButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (state.canRetryExit && !state.busy) retryButton.current?.focus();
  }, [state.canRetryExit, state.busy]);
  useEffect(() => {
    if (!state.confirming) return;
    const previous = returnFocus?.current ?? document.activeElement;
    const dialog = ref.current;
    // showModal focuses the first action. React autoFocus would also run on
    // mount while this dialog is closed, taking focus from WebKit navigation.
    dialog?.showModal();
    return () => {
      dialog?.close();
      requestAnimationFrame(() => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); });
    };
  }, [state.confirming, returnFocus]);
  return <>
    {state.canRetryExit && <Notice tone="error" className="exit-retry" actions={
      <button ref={retryButton} className="quiet-button" type="button" disabled={state.busy}
        onClick={() => { if (onRetry) onRetry(); else void lifecycle.retryExit(); }}>{text.retryExit}</button>}>
      {lessonError(language, state.error)}
    </Notice>}
    <dialog ref={ref} className="voice-details-dialog session-exit" aria-labelledby={id} aria-describedby={`${id}-description`}
      onCancel={event => { event.preventDefault(); lifecycle.decide('cancel'); }}>
      <Icon name="hangUp" size={32} />
      <h2 id={id}>{text.confirmExit}</h2>
      <p id={`${id}-description`}>{text.exitExplanation}</p>
      <div className="session-exit-actions">
        <button type="button" className="quiet-button" onClick={() => lifecycle.decide('cancel')}>{text.cancel}</button>
        <button type="button" className="quiet-button" onClick={() => lifecycle.decide('confirm')}>{text.leave}</button>
      </div>
    </dialog>
  </>;
}
