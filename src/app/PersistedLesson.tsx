import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { copyFor } from '../ui/course-copy';
import type { ActivePractice, LearnerSettings, LearningLanguage, LessonMode, ProgressSink, SessionCommands } from '../contracts';
import type { TutorVoice } from '../foundation/live-model';
import type { LessonRenderer } from './LessonSession';
import type { SessionLifecycle } from './session-lifecycle';
import { useRootExitRegistration } from './navigation-context';
import type { WrittenActivityBinding } from '../features/progress/use-written-activity';
import type { PracticeEntry } from '../platform/application-client';
import type { LessonLoader } from './lesson-assets';
import { Notice } from '../ui/Notice';
import { LoadingStatus } from '../ui/LoadingStatus';
import type { WrittenSnapshotStore } from '../features/progress/written-snapshot-store';

export interface SessionProgressBinding {
  sink: ProgressSink; canWrite(): boolean; freezeWrites(): void; releasePreparation(): void;
  writtenPractice?: import('../features/progress/written-snapshot').WrittenPracticeBinding;
  writtenActivity?: WrittenActivityBinding; status?: ReactNode; hasQueueError?(): boolean; dispose?(): void;
}
export interface PersistedSessionServices {
  readonly actorId: string;
  readonly commands: SessionCommands;
  loadLesson?: LessonLoader;
  enter?(input: { mode: LessonMode; language?: LearningLanguage; operationId: string }): Promise<PracticeEntry>;
  current?(signal?: AbortSignal): Promise<ActivePractice | null>;
  reconcileClose?(sessionId: string): Promise<void>;
  reconcileStart?(sessionId: string, operationId: string): Promise<void>;
  reportCall?(segment: import('../contracts').CallSegmentRef, intervals: readonly { start: string; end: string }[]): Promise<void>;
  prepareSnapshots?(): Promise<WrittenSnapshotStore>;
  progress(sessionId: string, mode?: LessonMode, language?: LearningLanguage, writtenStreamId?: string, snapshots?: WrittenSnapshotStore): SessionProgressBinding | Promise<SessionProgressBinding>;
}
type PreparedLesson = ActivePractice & {
  progress: SessionProgressBinding;
  renderer?: LessonRenderer;
  Session: typeof import('./LessonSession').LessonSession;
};

/** Start only on committed navigation. A card focus or a cancelled gesture has no side effects. */
export function beginLessonEntry(services: PersistedSessionServices, mode: LessonMode, language: LearningLanguage) {
  const input = { mode, language, operationId: crypto.randomUUID() };
  const result = (async (): Promise<PracticeEntry> => services.enter ? services.enter(input)
    : { session: await services.commands.create(input), callState: 'none' })();
  // Navigation can be superseded before React commits the consumer.
  void result.catch(() => {});
  return { services, mode, language, result };
}
export type LessonEntry = ReturnType<typeof beginLessonEntry>;

/** Enter atomically selects the saved practice before mounting any producer. */
export function PersistedLesson({ mode, services, arrival, ...props }: {
  arrival?: LessonEntry | undefined;
  tutorVoice: TutorVoice;
  onRetryExit: () => void;
  mode: LessonMode; services: PersistedSessionServices; settings: LearnerSettings; preferencesOpen: boolean;
  voiceStatusTarget: HTMLElement | null; renderLesson?: LessonRenderer | undefined; fallback: ReactNode;
}) {
  const language = props.settings.learningLanguage;
  const [attempt, setAttempt] = useState(0);
  const [prepared, setPrepared] = useState<PreparedLesson | null>(null);
  const [blockingCall, setBlockingCall] = useState<ActivePractice | null>(null);
  const [endingCall, setEndingCall] = useState(false);
  const [endFailed, setEndFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<Promise<PreparedLesson> | null>(null);
  const lifetime = useRef(0);
  useLayoutEffect(() => {
    let current = true; const generation = ++lifetime.current; setFailed(false); setBlockingCall(null);
    // Fetch the selected UI alongside entry. A failed download must still wait
    // for the canonical session operation before exposing the existing retry.
    pending.current ??= (async (): Promise<PreparedLesson> => {
      const loading = Promise.all([import('./LessonSession'), services.loadLesson?.(mode, language, 'enter')]).catch(() => null);
      const incoming = !attempt && arrival?.services === services && arrival.mode === mode && arrival.language === language
        ? arrival : beginLessonEntry(services, mode, language);
      const snapshots = services.prepareSnapshots?.().catch(() => undefined);
      try {
        const entry = await incoming.result;
        const assets = await loading;
        if (!assets) throw new Error('Lesson assets unavailable');
        const [{ LessonSession: Session }, renderer] = assets;
        const { session } = entry;
        if (session.mode !== mode || (session.language ?? 'en') !== language || session.status !== 'open' || !session.sessionId) throw new Error('Canonical session mismatch');
        const progress = await services.progress(session.sessionId, mode, language, entry.writtenStreamId, await snapshots);
        return { ...entry, Session, ...(renderer && { renderer }), progress };
      } catch (error) {
        void snapshots?.then(store => store?.close()).catch(() => {});
        throw error;
      }
    })();
    const work = pending.current;
    void work.then(value => {
      if (current) setPrepared(value);
    }).catch(async () => {
      if (!current) return;
      pending.current = null;
      try {
        const active = await services.current?.();
        if (current && active && active.callState !== 'none') setBlockingCall(active);
      } catch { /* A failed read must not invent an active call. */ }
      if (current) setFailed(true);
    });
    return () => { current = false; queueMicrotask(() => {
      if (generation === lifetime.current) void work.then(value => value.progress.dispose?.()).catch(() => {});
    }); };
  }, [services, mode, language, attempt, arrival]);
  function retryEntry() { setEndFailed(false); pending.current = null; setAttempt(value => value + 1); }
  const register = useRootExitRegistration();
  useEffect(() => {
    if (!prepared && failed) return register?.(async destination => endingCall ? null : destination);
  }, [register, prepared, failed, endingCall]);
  async function endBlockingCall() {
    if (!blockingCall || endingCall || !services.reconcileClose) return;
    setEndFailed(false); setEndingCall(true);
    try { await services.reconcileClose(blockingCall.session.sessionId); retryEntry(); }
    catch { setEndFailed(true); }
    finally { setEndingCall(false); }
  }
  const text = copyFor(language);
  if (!prepared && blockingCall) return <Notice className="entry-notice" tone={endFailed ? 'error' : 'warning'} actions={<>
    {services.reconcileClose && <button className="quiet-button" disabled={endingCall} onClick={() => void endBlockingCall()}>
      {endingCall ? text('Ending call…', 'Fin de l’appel…', 'Encerrando chamada…') : text('End current call', 'Raccrocher', 'Encerrar chamada atual')}</button>}
    <button className="quiet-button" disabled={endingCall} onClick={retryEntry}>{text('Check call status', 'Vérifier l’état de l’appel', 'Verificar chamada')}</button>
  </>}>
    {endFailed ? text('We couldn’t confirm the call ended. Check its status before trying again.',
      'Impossible de confirmer la fin de l’appel. Vérifie son état avant de réessayer.', 'Não foi possível confirmar o fim da chamada. Confira o estado da chamada antes de tentar novamente.')
      : text('A tutor call is still open. End it before switching exercises.', 'Un appel avec le tuteur est en cours. Raccroche avant de changer d’exercice.', 'Uma chamada com o tutor ainda está aberta. Encerre a chamada antes de trocar de exercício.')}
  </Notice>;
  if (!prepared) return failed ? <Notice tone="error" className="entry-notice" actions={
    <button className="quiet-button" onClick={retryEntry}>{text('Try opening lesson again', 'Rouvrir la leçon', 'Tentar abrir a lição novamente')}</button>}>
      {text('The lesson could not be opened. Your previous work has not been discarded.', 'Impossible d’ouvrir la leçon. Ton travail est conservé.', 'Não foi possível abrir a lição. Suas respostas anteriores foram mantidas.')}
    </Notice>
    : <LoadingStatus variant="lesson">{text('Opening lesson…', 'Ouverture de la leçon…', 'Abrindo lição…')}</LoadingStatus>;
  return <BoundLesson key={prepared.session.sessionId} mode={mode} services={services} prepared={prepared} {...props} />;
}
function BoundLesson({ prepared, services, renderLesson: fallbackRenderer, ...props }: {
  onRetryExit: () => void;
  tutorVoice: TutorVoice;
  prepared: PreparedLesson; services: PersistedSessionServices; mode: LessonMode; settings: LearnerSettings; preferencesOpen: boolean;
  voiceStatusTarget: HTMLElement | null; renderLesson?: LessonRenderer | undefined; fallback: ReactNode;
}) {
  const { session: { sessionId }, progress, callState, Session, renderer: renderLesson = fallbackRenderer } = prepared;
  const register = useRootExitRegistration();
  const alive = useRef(true); const approved = useRef<string | null>(null); const cleanup = useRef<(() => void) | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const lifecyclePorts = useMemo(() => ({ ...(services.reportCall ? { reportCall: services.reportCall } : {}), ...(services.reconcileClose ? { reconcileClose: () => services.reconcileClose!(sessionId) } : {}), sessions: services.commands, progress: progress.sink,
    freezeWrites: progress.freezeWrites, releasePreparation: progress.releasePreparation,
    operationId: () => crypto.randomUUID(), isCurrent: () => alive.current,
    navigate: (target: string) => { approved.current = target; },
  }), [services, progress]);
  const registerLifecycle = useCallback((lifecycle: SessionLifecycle | null) => {
    cleanup.current?.(); cleanup.current = null;
    if (!lifecycle) return;
    cleanup.current = register?.(async destination => {
      // A retry must return through the navigator that owns the URL and the view.
      const result = await (lifecycle.getSnapshot().canRetryExit ? lifecycle.retryExit(destination) : lifecycle.requestExit(destination));
      return (result === 'closed' || result === 'saved') && alive.current ? approved.current : null;
    }) ?? null;
  }, [register]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; cleanup.current?.(); }; }, []);
  const language = props.settings.learningLanguage;
  return <Session {...props} sessionId={sessionId} lifecyclePorts={lifecyclePorts} registerLifecycle={registerLifecycle}
      syncStatus={<>{saveFailed && <Notice tone="error">{language === 'pt' ? 'Alguns resultados ainda não foram salvos. Mantenha a lição aberta durante a recuperação.' : language === 'fr'
        ? 'Certains résultats restent à enregistrer. Garde la leçon ouverte pendant la récupération des données.'
        : 'Some practice results have not been saved. Keep this lesson open while the pending queue is recovered.'}</Notice>}{progress.status}</>}
      initialCallState={callState} endRestoredCall={async () => {
        if (!services.reconcileClose) throw new Error('Call cleanup is unavailable');
        await services.reconcileClose(sessionId);
      }} checkRestoredCall={async startOperationId => {
        if (!services.current) throw new Error('Call status is unavailable');
        const current = await services.current(AbortSignal.timeout(10000));
        if (current?.session.sessionId !== sessionId) return 'changed';
        if (startOperationId && current.callState === 'none') {
          if (!services.reconcileStart) throw new Error('Call recovery unavailable');
          await services.reconcileStart(sessionId, startOperationId);
        }
        return current.callState;
      }}
      renderLesson={(mode, lesson) => {
        const bound = { ...lesson, ...(progress.writtenPractice ? { writtenPractice: progress.writtenPractice } : {}), ...(progress.writtenActivity ? { writtenActivity: progress.writtenActivity } : {}), progressSink: progress.sink, canWrite: progress.canWrite, onProgressError: () => { if (!progress.hasQueueError?.()) setSaveFailed(true); } };
        return renderLesson?.(mode, bound);
      }} />;
}
