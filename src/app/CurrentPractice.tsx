import { useEffect, useState } from 'react';
import { FRENCH_VERB_FORMS, VERB_FORMS, type ActivePractice, type LearningLanguage, type LessonMode } from '../contracts';
import { Icon } from '../ui/Icon';
import { LoadingStatus } from '../ui/LoadingStatus';
import { Notice } from '../ui/Notice';
import { MODES, modeHref, spanishLessons } from './routes';
import { networkHints } from './lesson-assets';
import type { WrittenPracticeSnapshot } from '../features/progress/written-snapshot';

type Session = ActivePractice['session'];
type Summary = { mode: LessonMode; filled: number | null; total: number; callOpen: boolean };
type Result = Summary | 'empty' | 'other-language' | 'error' | 'loading';

function filledFields(draft: WrittenPracticeSnapshot, language: LearningLanguage) {
  if (draft.kind === 'sentence') return Number(Boolean(draft.draft.trim())) + Number(draft.selectedTense !== null);
  const forms = language === 'fr' ? FRENCH_VERB_FORMS : VERB_FORMS;
  const editable = draft.kind === 'verb-visible' ? forms.slice(1) : forms;
  return editable.filter(form => draft.drafts[form]?.trim()).length;
}

const loadStorage = () => import('../features/progress/written-snapshot-store').catch(() => null);

// Keep the account's current lesson visible even if a local draft cannot be read.
// Only a field count leaves this function. A filled field is not an assessment.
async function localCount(userId: string, session: Session, signal: AbortSignal, loading = loadStorage()) {
  try {
    const storage = await loading;
    if (!storage || signal.aborted) return null;
    const store = storage.createIndexedDbWrittenSnapshotStore();
    try {
      const draft = await store.load({ userId, sessionId: session.sessionId }, session.mode);
      return draft ? filledFields(draft, session.language ?? 'en') : null;
    } finally { await store.close(); }
  } catch { return null; }
}

/** Mounted only while the learner has the progress dialog open. */
export function CurrentPractice({ userId, language, current }: {
  userId: string; language: LearningLanguage; current(signal?: AbortSignal): Promise<ActivePractice | null>;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>('loading');
  const french = language === 'fr';
  const text = (en: string, es: string) => french ? es : en;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read(): Promise<Result> {
      if (signal.aborted) return 'loading';
      // Fetch code while checking the active session. Opening IndexedDB and
      // reading the draft still require the matching authenticated response.
      const loading = networkHints()?.saveData ? undefined : loadStorage();
      const practice = await current(signal);
      if (!practice) return 'empty';
      const { session } = practice;
      if ((session.language ?? 'en') !== language) return 'other-language';
      const filled = await localCount(userId, session, signal, loading);
      return { mode: session.mode, filled, total: session.mode === 'verb-image' ? 3 : 2, callOpen: practice.callState !== 'none' };
    }
    void Promise.resolve().then(read).then(value => {
      if (!signal.aborted) setResult(value);
    }, () => { if (!signal.aborted) setResult('error'); });
    return () => controller.abort();
  }, [current, attempt, language, userId]);
  if (result === 'loading') return <LoadingStatus>{text('Checking your practice…', 'Consultando tu práctica…')}</LoadingStatus>;
  if (result === 'error') return <Notice tone="error" className="practice-summary" actions={
    <button type="button" className="quiet-button" onClick={() => { setResult('loading'); setAttempt(value => value + 1); }}>
      {text('Try again', 'Reintentar')}
    </button>}>{text('We couldn’t check your last lesson. Check your connection and try again.',
      'No pudimos consultar tu última clase. Revisá tu conexión y volvé a intentarlo.')}</Notice>;
  if (result === 'other-language') return <Notice className="practice-summary">
    {text('Your latest lesson is in French. Choose French in Preferences under Learning to continue it.',
      'Tu última clase es de inglés. Para retomarla, elegí inglés en Preferencias, en la sección Aprendizaje.')}
  </Notice>;
  const mode = result === 'empty' ? 'verb-image' : result.mode;
  const item = MODES.find(candidate => candidate.id === mode)!;
  const filled = result === 'empty' ? null : result.filled;
  return <div className="practice-summary" data-mode={mode}>
    <Icon name="progress" size={42} />
    {result === 'empty' ? <>
      <h4>{text('Ready for your first lesson?', '¿Empezamos con la primera clase?')}</h4>
      <p>{text('Try a picture exercise. Your latest lesson will appear here so you can pick up where you left off.',
        'Probá un ejercicio con imágenes. Acá vas a ver tu última clase para retomarla cuando quieras.')}</p>
    </> : <>
      <span className="eyebrow">{text('Latest lesson', 'Última clase')}</span>
      <h4>{french ? spanishLessons[mode].title : item.title}</h4>
      {filled === null ? <p>{text('No draft is available on this device.', 'No hay un borrador disponible en este dispositivo.')}</p> : <>
        <div className="practice-fields" aria-hidden="true">{Array.from({ length: result.total }, (_, index) =>
          <span key={index} data-filled={index < filled} />)}</div>
        <p>{french ? `${filled} de ${result.total} campos completados en este dispositivo.`
          : `${filled} of ${result.total} fields filled on this device.`}</p>
      </>}
      {result.callOpen && <Notice tone="warning">{text('Check your previous call in the lesson.', 'Revisá el estado de tu llamada anterior dentro de la clase.')}</Notice>}
    </>}
    <a href={modeHref(mode)}>{result === 'empty' ? text('Start picture practice', 'Empezar con imágenes') : text('Continue lesson', 'Retomar clase')}
      <Icon name="arrowRight" size={18} />
    </a>
  </div>;
}
