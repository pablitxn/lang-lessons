import { Icon } from '../ui/Icon';
import { useInterfaceSounds } from '../ui/interface-sounds-context';
import { Notice } from '../ui/Notice';
import { LoadingStatus } from '../ui/LoadingStatus';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { ActivePractice, LearnerSettings, LessonMode, LessonModuleProps, VoiceAdapter, VoiceState } from '../contracts';
import type { TutorVoice } from '../foundation/live-model';
import { createRealtimeVoiceAdapter, waitForRealtimeReleases } from '../voice/realtime';
import { createLiveBuffer } from '../voice/live-audio';
import { checkVoiceAvailability, createSessionRuntime } from './session-runtime';
import { createSessionLifecycle, type SessionLifecycle, type SessionLifecyclePorts } from './session-lifecycle';
import { SessionExitDialog } from './SessionExitDialog';
import { VoiceStatus } from './VoiceStatus';
import { lessonError, lessonMessages } from './lesson-messages';

const idleLifecycle = { frozen: false, busy: false, callStarting: false, canRetryExit: false, error: '', callError: '' };
const idleSubscribe = () => () => {};
const idleSnapshot = () => idleLifecycle;

export interface ComposedLessonProps extends LessonModuleProps {
  writtenPractice?: import('../features/progress/written-snapshot').WrittenPracticeBinding;
  writtenActivity?: import('../features/progress/use-written-activity').WrittenActivityBinding;
  practicePaused: boolean;
  connectionState: VoiceState; microphoneMuted: boolean; onStartVoice: () => void; onStopVoice: () => void;
  claimUtterance: (utteranceId: string) => void;
  sessionControls: ReactNode;
  rootVoiceError: string;
}
export type LessonRenderer = (mode: LessonMode, props: ComposedLessonProps) => ReactNode;
export function LessonSession({ mode, settings, preferencesOpen, renderLesson, fallback, voiceAdapter, tutorVoice, voiceStatusTarget = null, sessionId, lifecyclePorts, registerLifecycle, initialCallState = 'none', endRestoredCall, checkRestoredCall, syncStatus, onRetryExit }: {
  onRetryExit?: () => void;
  mode: LessonMode; settings: LearnerSettings; preferencesOpen: boolean;
  renderLesson?: LessonRenderer | undefined; fallback: ReactNode;
  /** Internal fixture seam. The application always creates the live adapter. */
  voiceAdapter?: VoiceAdapter;
  tutorVoice: TutorVoice;
  voiceStatusTarget?: HTMLElement | null;
  sessionId?: string;
  lifecyclePorts?: SessionLifecyclePorts;
  registerLifecycle?: (lifecycle: SessionLifecycle | null) => void;
  initialCallState?: ActivePractice['callState'];
  endRestoredCall?: () => Promise<void>;
  checkRestoredCall?: (startOperationId?: string) => Promise<ActivePractice['callState'] | 'changed'>;
  syncStatus?: ReactNode;
}) {
  const [restoredCall, setRestoredCall] = useState(initialCallState);
  const [restoredCallBusy, setRestoredCallBusy] = useState(false);
  const [restoredCallError, setRestoredCallError] = useState(false);
  const mounted = useRef(false);
  const restoredCallPending = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function resolveRestoredCall(end: boolean) {
    if (restoredCallPending.current) return;
    restoredCallPending.current = true; setRestoredCallBusy(true); setRestoredCallError(false);
    try {
      if (end) {
        if (!endRestoredCall) throw new Error('Call cleanup is unavailable');
        await endRestoredCall();
      }
      if (!checkRestoredCall) throw new Error('Call status is unavailable');
      const state = await checkRestoredCall();
      if (mounted.current) setRestoredCall(state === 'changed' ? 'none' : state);
    } catch {
      if (mounted.current) setRestoredCallError(true);
    } finally { restoredCallPending.current = false; if (mounted.current) setRestoredCallBusy(false); }
  }
  // The adapter survives preference edits. Only the next connection reads this choice.
  const nextVoice = useRef(tutorVoice);
  useLayoutEffect(() => { nextVoice.current = tutorVoice; }, [tutorVoice]);
  // Authenticated calls already check readiness before allocating their segment.
  const negotiatedChannel = useRef(false);
  const pendingBuffer = useRef<ReturnType<typeof createLiveBuffer> | undefined>(undefined);
  const prepareConnection = (signal: AbortSignal) => checkVoiceAvailability(signal, fetch, supported => {
    negotiatedChannel.current = supported;
  });
  const [runtime] = useState(() => createSessionRuntime(voiceAdapter ?? createRealtimeVoiceAdapter({
    negotiatedChannel: () => negotiatedChannel.current,
    tutorVoice: () => nextVoice.current,
    takeBuffer() {
      const buffer = pendingBuffer.current;
      pendingBuffer.current = undefined;
      return buffer;
    },
  }), sessionId ?? crypto.randomUUID(), lifecyclePorts ? {} : { prepareConnection }));
  const [availability, setAvailability] = useState<{ ready: boolean; checking: boolean; error: string }>({ ready: false, checking: true, error: '' });
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const availabilityRequest = useRef<AbortController | null>(null);
  const [lifecycle] = useState(() => lifecyclePorts ? createSessionLifecycle(runtime, lifecyclePorts, {
    prepareConnection,
    ...(!voiceAdapter && { waitForReleases: () => waitForRealtimeReleases() }),
    onUnavailable(error) {
      // A newer failed check supersedes any background readiness read.
      availabilityRequest.current?.abort();
      setAvailability({ ready: false, checking: false, error: error instanceof Error ? error.message : 'Voice is unavailable. Please try again.' });
    },
  }) : null);
  useEffect(() => {
    if (mode === 'situations') return;
    lifecycle?.cancelPress();
    const abort = new AbortController(); availabilityRequest.current = abort;
    setAvailability(previous => previous.checking ? previous : { ready: false, checking: true, error: '' });
    void checkVoiceAvailability(abort.signal).then(() => {
      if (!abort.signal.aborted) {
        lifecycle?.clearCallError();
        setAvailability({ ready: true, checking: false, error: '' });
      }
    }).catch(error => {
      if (!abort.signal.aborted) setAvailability({ ready: false, checking: false, error: error instanceof Error ? error.message : 'Voice is unavailable. Please try again.' });
    });
    return () => { abort.abort(); if (availabilityRequest.current === abort) availabilityRequest.current = null; };
  }, [availabilityAttempt, lifecycle, mode]);
  useEffect(() => {
    if (mode === 'situations') return;
    const refresh = () => {
      const { state } = runtime.getSnapshot();
      if (!lifecycle?.getSnapshot().callStarting && (state === 'offline' || state === 'error')) setAvailabilityAttempt(value => value + 1);
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [lifecycle, runtime, mode]);
  useEffect(() => {
    lifecycle?.activate();
    registerLifecycle?.(lifecycle);
    return () => { registerLifecycle?.(null); lifecycle?.dispose(); };
  }, [lifecycle, registerLifecycle]);
  const lifecycleState = useSyncExternalStore(lifecycle?.subscribe ?? idleSubscribe, lifecycle?.getSnapshot ?? idleSnapshot);
  const state = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  useEffect(() => {
    // A failed connection may coincide with a service outage. Recheck readiness
    // without reconnecting, while preserving the transport error for the learner.
    if (state.state === 'error' && state.error) setAvailabilityAttempt(value => value + 1);
  }, [state.state, state.error]);
  const start = () => {
    if (restoredCall !== 'none' || !availability.ready || !runtime.getSnapshot().contextReady
      || pendingBuffer.current || lifecycle?.getSnapshot().busy || runtime.getSnapshot().state === 'ready') return;
    // Keep browser user activation for Web Audio. No permission or remote
    // session is requested until the normal readiness checks have passed.
    const buffer = voiceAdapter ? undefined : createLiveBuffer();
    pendingBuffer.current = buffer;
    buffer?.activate();
    void (lifecycle ? lifecycle.start() : runtime.start()).catch(() => {
      /* The runtime exposes the current connection error. */
    }).finally(() => {
      if (pendingBuffer.current !== buffer) return;
      pendingBuffer.current = undefined;
      buffer?.dispose();
    });
  };
  useEffect(() => {
    const hide = () => {
      lifecycle?.cancelPress();
      if (lifecycle && lifecycle.getSnapshot().callStarting) void lifecycle.stop();
      else runtime.stop();
    };
    window.addEventListener('pagehide', hide);
    return () => { window.removeEventListener('pagehide', hide); runtime.stop(); };
  }, [runtime, lifecycle]);
  useEffect(() => { runtime.hold('root-preferences', preferencesOpen); }, [runtime, preferencesOpen]);

  const connecting = lifecycleState.callStarting || state.state === 'connecting' || state.state === 'reconnecting';
  const active = restoredCall !== 'none' || connecting || state.state === 'ready';
  const sounds = useInterfaceSounds();
  useLayoutEffect(() => active ? sounds?.pause() : undefined, [active, sounds]);
  const language = settings.learningLanguage;
  const text = lessonMessages[language];
  const error = lessonError(language, lifecycleState.error || lifecycleState.callError || state.error || availability.error);
  const status = restoredCall !== 'none' ? text.restored : !state.contextReady ? text.prepare : connecting ? text.connecting : error || (state.paused ? text.stopped
    : state.state !== 'ready' ? text.optional : state.assistantSpeaking ? text.speaking : state.muted ? text.muted
      : state.learnerSpeaking ? text.listening : text.ready);
  const callLabel = active ? text.stop : availability.checking ? text.checking : !availability.ready ? text.unavailable : text.start;
  const toggle = <button type="button" lang={text.lang} className={`voice-status-badge${active ? ' voice-status-active' : ''}`} aria-label={callLabel} title={active ? text.end : error || callLabel}
    aria-pressed={active} disabled={restoredCallBusy || lifecycleState.frozen || (!active && (lifecycleState.busy || !state.contextReady || !availability.ready || Boolean(lifecycleState.error)))}
    onPointerDown={event => {
      if (!active && !event.currentTarget.disabled && event.isPrimary && event.button === 0) lifecycle?.preparePress();
    }}
    onPointerCancel={lifecycle?.cancelPress}
    onPointerLeave={event => { if (event.buttons) lifecycle?.cancelPress(); }}
    onKeyDown={lifecycle?.cancelPress}
    onClick={restoredCall !== 'none' ? () => void resolveRestoredCall(true) : active ? () => { if (lifecycle) void lifecycle.stop(); else runtime.pause(); } : start}>
    <Icon name={active ? 'hangUp' : 'phone'} />
  </button>;
  const sessionControls = <div className="voice-call-actions ll-actions" lang={text.lang} role="group" aria-label={text.controls}>
    {state.assistantSpeaking && <button type="button" className="ll-button voice-interrupt" aria-label={text.interrupt}
      onClick={() => runtime.voice.interrupt()}>{text.interruptLabel}</button>}
    <button type="button" className="ll-button voice-microphone" disabled={state.state !== 'ready'} aria-pressed={state.muted}
      title={state.muted ? text.unmute : text.mute} onClick={() => runtime.voice.setMuted(!state.muted)}>
      <Icon name="voice" /><span>{state.muted ? text.unmute : text.mute}</span>
    </button>
  </div>;
  const lesson = renderLesson?.(mode, { settings, voice: runtime.voice, sessionId: runtime.sessionId, onComplete: () => {},
    practicePaused: preferencesOpen || lifecycleState.frozen, connectionState: state.state, microphoneMuted: state.muted, onStartVoice: start, onStopVoice: () => { if (lifecycle) void lifecycle.stop(); else runtime.pause(); },
    claimUtterance: runtime.claimUtterance, sessionControls, rootVoiceError: !active && !lifecycleState.canRetryExit ? state.error : '' });
  return <div className="lesson-workspace">
    {lifecycleState.frozen && !lifecycleState.error && <LoadingStatus variant="saving">
      {language === 'pt' ? 'Salvando sua prática…' : language === 'fr' ? 'Enregistrement de ta progression…' : 'Saving your practice…'}
    </LoadingStatus>}
    <section className="lesson-panel" lang={text.lang} aria-label={text.exercise} tabIndex={0}>
      {lifecycle && <SessionExitDialog lifecycle={lifecycle} language={language} {...(onRetryExit && { onRetry: onRetryExit })} />}
      <div className="lesson-sheet panel" inert={lifecycleState.frozen}>
        {mode !== 'situations' && <VoiceStatus language={language} status={status} ready={state.state === 'ready'} active={restoredCall === 'none' && active}
          controls={sessionControls} toggle={toggle} target={voiceStatusTarget} />}
        {restoredCall !== 'none' && <Notice className="voice-notice" tone={restoredCallError ? 'error' : 'warning'}
          actions={<button className="quiet-button" disabled={restoredCallBusy} onClick={() => void resolveRestoredCall(false)}>{text.checkCall}</button>}>
          <p className="voice-call-error">{restoredCallError ? text.unconfirmed : status}</p>
        </Notice>}
        {error && !active && !lifecycleState.canRetryExit &&
          <Notice className="voice-notice" tone={lifecycleState.error ? 'error' : state.error ? 'warning' : 'info'} actions={
            !lifecycleState.error
              ? <button type="button" className="quiet-button" aria-label={text.checkAvailability} disabled={availability.checking}
                  onClick={() => setAvailabilityAttempt(value => value + 1)}>{text.checkVoice}</button>
              : !lifecycleState.frozen && <button type="button" className="quiet-button" disabled={lifecycleState.busy || !checkRestoredCall}
                  onClick={() => { if (checkRestoredCall) void lifecycle?.checkCall(checkRestoredCall, setRestoredCall); }}>{text.checkCall}</button>
          }><p className="voice-call-error">{error}</p></Notice>}
        {lesson ?? fallback}
      </div>
      {!lifecycleState.canRetryExit && <div className="practice-sync">{syncStatus}</div>}
    </section>
  </div>;
}
