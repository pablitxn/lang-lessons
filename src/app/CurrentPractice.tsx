import { useEffect, useState } from 'react';
import { copyFor } from '../ui/course-copy';
import { situationChoices, situationIds } from '../content/situation-choices';
import { verbFormsForLanguage, type ActivePractice, type LearningLanguage, type LessonMode } from '../contracts';
import { Icon } from '../ui/Icon';
import { LoadingStatus } from '../ui/LoadingStatus';
import { Notice } from '../ui/Notice';
import { lessonModes, modeHref, frenchLessons, portugueseLessons } from './routes';
import { networkHints } from './lesson-assets';
import type { WrittenPracticeSnapshot } from '../features/progress/written-snapshot';

type Session = ActivePractice['session'];
type Summary = { mode: LessonMode; filled: number | null; total: number; callOpen: boolean };
type Result = Summary | 'empty' | { other: LearningLanguage } | 'error' | 'loading';

function filledFields(draft: WrittenPracticeSnapshot, language: LearningLanguage) {
  if (draft.kind === 'situations') return (draft.language ?? 'fr') !== language ? null : draft.scenes.filter(scene => scene.completedBefore || scene.answers.length === situationChoices[scene.id].length).length;
  if (draft.kind === 'sentence') return Number(Boolean(draft.draft.trim())) + Number(draft.selectedTense !== null);
  const forms = verbFormsForLanguage(language);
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
  const text = copyFor(language);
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
      if ((session.language ?? 'en') !== language) return { other: session.language ?? 'en' };
      const filled = await localCount(userId, session, signal, loading);
      return { mode: session.mode, filled, total: session.mode === 'situations' ? situationIds.length : session.mode === 'verb-image' ? 3 : 2, callOpen: practice.callState !== 'none' };
    }
    void Promise.resolve().then(read).then(value => {
      if (!signal.aborted) setResult(value);
    }, () => { if (!signal.aborted) setResult('error'); });
    return () => controller.abort();
  }, [current, attempt, language, userId]);
  if (result === 'loading') return <LoadingStatus>{text('Checking your practice…', 'Chargement de ta progression…', 'Verificando sua prática…')}</LoadingStatus>;
  if (result === 'error') return <Notice tone="error" className="practice-summary" actions={
    <button type="button" className="quiet-button" onClick={() => { setResult('loading'); setAttempt(value => value + 1); }}>
      {text('Try again', 'Réessayer', 'Tentar novamente')}
    </button>}>{text('We couldn’t check your last lesson. Check your connection and try again.',
      'Impossible de retrouver ta dernière leçon. Vérifie ta connexion et réessaie.', 'Não foi possível verificar sua última lição. Confira a conexão e tente novamente.')}</Notice>;
  if (typeof result === 'object' && 'other' in result) {
    const name = { en: text('English', 'Anglais', 'inglês'), fr: text('French', 'Français', 'francês'),
      pt: text('Portuguese', 'Portugais', 'português') }[result.other];
    return <Notice className="practice-summary">{text(
      `Your latest lesson is in ${name}. Choose ${name} in Preferences under Learning to continue it.`,
      `Ta dernière leçon était en ${name.toLowerCase()}. Pour la reprendre, choisis ${name} dans la section Apprentissage des préférences.`,
      `Sua última lição foi em ${name}. Para continuar, escolha ${name} em Preferências, na seção Aprendizado.`,
    )}</Notice>;
  }
  const mode = result === 'empty' ? 'verb-image' : result.mode;
  const item = lessonModes(language).find(candidate => candidate.id === mode)!;
  const filled = result === 'empty' ? null : result.filled;
  return <div className="practice-summary" data-mode={mode}>
    <Icon name="progress" size={42} />
    {result === 'empty' ? <>
      <h4>{text('Ready for your first lesson?', 'On commence la première leçon ?', 'Vamos começar sua primeira lição?')}</h4>
      <p>{text('Try a picture exercise. Your latest lesson will appear here so you can pick up where you left off.',
        'Essaie un exercice en images. Ta dernière leçon apparaîtra ici pour que tu puisses la reprendre à tout moment.', 'Experimente uma atividade com imagens. Sua última lição vai aparecer aqui para você continuar de onde parou.')}</p>
    </> : <>
      <span className="eyebrow">{text('Latest lesson', 'Dernière leçon', 'Última lição')}</span>
      <h4>{language === 'pt' ? portugueseLessons[mode].title : french ? frenchLessons[mode].title : item.title}</h4>
      {filled === null ? <p>{text('No draft is available on this device.', 'Aucun brouillon sur cet appareil.', 'Nenhum rascunho disponível neste dispositivo.')}</p> : <>
        <div className="practice-fields" aria-hidden="true">{Array.from({ length: result.total }, (_, index) =>
          <span key={index} data-filled={index < filled} />)}</div>
        <p>{language === 'pt' ? (mode === 'situations' ? `${filled} de ${result.total} cenas concluídas neste dispositivo.`
          : `${filled} de ${result.total} campos preenchidos neste dispositivo.`)
          : mode === 'situations' ? `Scènes terminées sur cet appareil : ${filled} sur ${result.total}.`
          : french ? `Champs remplis sur cet appareil : ${filled} sur ${result.total}.`
          : `${filled} of ${result.total} fields filled on this device.`}</p>
      </>}
      {result.callOpen && <Notice tone="warning">{text('Check your previous call in the lesson.', 'Vérifie l’état de ton dernier appel dans la leçon.', 'Confira a chamada anterior na lição.')}</Notice>}
    </>}
    <a href={modeHref(mode)}>{result === 'empty' ? text('Start picture practice', 'Commencer avec les images', 'Começar com imagens') : text('Continue lesson', 'Reprendre la leçon', 'Continuar lição')}
      <Icon name="arrowRight" size={18} />
    </a>
  </div>;
}
