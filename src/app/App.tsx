import { Icon } from '../ui/Icon';
import { BrandMark } from '../ui/BrandMark';
import { setDocumentIcon } from '../ui/app-icons';
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, languageTags, type CurrentUser, type LearnerSettings, type LearningLanguage, type LessonMode } from '../contracts';
import { resolveVoices, type AppSettings } from '../foundation/voice-preferences';
import { browserStorage, loadSettings, saveSettings } from '../platform/settings-store';
import { createAccountSettings, type AccountSettingsApi } from '../platform/account-settings';
import { resolveLessonRoute } from './routes';
import type { LessonRenderer } from './LessonSession';
import { beginLessonEntry, PersistedLesson, type LessonEntry, type PersistedSessionServices } from './PersistedLesson';
import { Preferences } from './Preferences';
import { CurrentPractice } from './CurrentPractice';
import { LessonCatalog } from './LessonCatalog';
import { LessonNavigation } from './LessonNavigation';
import { LoadingStatus } from '../ui/LoadingStatus';
import { Notice } from '../ui/Notice';
import { LessonToolsVisible } from '../ui/mobile/lesson-tools-context';
import { createRootNavigator } from './root-navigation';
import { RootExitRegistration, type RegisterRootExit } from './navigation-context';
import { createInterfaceSounds } from '../platform/interface-sounds';
import { InterfaceSounds } from '../ui/interface-sounds-context';
import { ReadAloudProvider } from '../ui/ReadAloud';
import '../ui/read-aloud.css';
import './global.css';
import './lesson-motion.css';

const StandaloneLesson = lazy(() => import('./LessonSession').then(module => ({ default: module.LessonSession })));

export interface AppProps {
  lessons?: Partial<Record<LessonMode, ReactNode>>; renderLesson?: LessonRenderer;
  /** Enable when P4 is integrated; no registered exit ports then means fail closed. */
  requireExitRegistration?: boolean;
  /** Supplied only after the owning feature/server authorizes its data. No access grant here. */
  homeProgress?: ReactNode;
  sessionServices?: PersistedSessionServices;
  homeContent?: ReactNode;
  onSignOut?: () => Promise<void>;
  accountEmail?: string | undefined;
  account?: CurrentUser;
  profileSettings?: ReactNode | ((language: LearningLanguage) => ReactNode);
  preferencesApi?: AccountSettingsApi;
}
export function App({ lessons = {}, renderLesson, requireExitRegistration = false, homeProgress, sessionServices, homeContent, onSignOut, accountEmail, account, profileSettings, preferencesApi }: AppProps) {
  const [settings, setSettings] = useState<AppSettings>(() => preferencesApi ? { ...DEFAULT_SETTINGS, difficulty: { ...DEFAULT_SETTINGS.difficulty } } : loadSettings(browserStorage()));
  const [sounds] = useState(createInterfaceSounds);
  useLayoutEffect(sounds.mount, [sounds]);
  useLayoutEffect(() => { sounds.configure(settings); }, [sounds, settings]);
  const [settingsReady, setSettingsReady] = useState(!preferencesApi);
  const [sessionLanguage, setSessionLanguage] = useState<LearningLanguage>(settings.learningLanguage);
  const languageSwitchPending = useRef(false);
  const accountSettings = useRef<ReturnType<typeof createAccountSettings> | null>(null);
  const [mode, setMode] = useState(() => preferencesApi ? null : resolveLessonRoute(window.location.hash, settings.learningLanguage));
  const [arrival, setArrival] = useState<LessonEntry>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { tutor: tutorVoice, reading, situation, speed } = resolveVoices(settings);
  const [resumeLearning, setResumeLearning] = useState(false);
  const [voiceStatusTarget, setVoiceStatusTarget] = useState<HTMLDivElement | null>(null);
  const [notice, setNotice] = useState('');
  const [syncFailed, setSyncFailed] = useState(false);
  useEffect(() => {
    if (!account || !preferencesApi) return;
    const controller = createAccountSettings({ accountId: account.id, api: preferencesApi, storage: browserStorage() });
    accountSettings.current = controller;
    let alive = true;
    const update = () => {
      const next = controller.getSnapshot();
      setSettings(next.settings); setNotice(next.notice); setSyncFailed(next.syncFailed);
    };
    const unsubscribe = controller.subscribe(update);
    const sync = () => { void controller.sync(); };
    const visible = () => { if (document.visibilityState === 'visible') sync(); };
    update(); void controller.sync().finally(() => {
      if (!alive) return;
      const language = controller.getSnapshot().settings.learningLanguage;
      setSessionLanguage(language);
      setMode(resolveLessonRoute(window.location.hash, language));
      setSettingsReady(true);
    });
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', visible);
    return () => {
      alive = false;
      window.removeEventListener('online', sync); document.removeEventListener('visibilitychange', visible);
      unsubscribe(); controller.dispose(); accountSettings.current = null;
    };
  }, [account?.id, preferencesApi]);
  const modeRef = useRef(mode); modeRef.current = mode;
  const catalogScroll = useRef(0);
  const lastDestination = useRef('#/');
  const previousMode = useRef(mode);
  const guard = useRef<null | ((hash: string) => Promise<string | null>)>(null);
  const exitReady = useRef<(() => void) | null>(null);
  const [pendingDestination, setPendingDestination] = useState<string | null>(null);
  const navigator = useRef<ReturnType<typeof createRootNavigator> | null>(null);
  const [navigationError, setNavigationError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const signOutPending = useRef(false);
  const logoutNavigation = useRef(false);
  const registerExit = useCallback<RegisterRootExit>(handler => {
    let alive = true;
    const registered = async (hash: string) => {
      const approved = await handler(hash);
      return alive && guard.current === registered ? approved : null;
    };
    guard.current = registered;
    exitReady.current?.();
    exitReady.current = null;
    return () => { alive = false; if (guard.current === registered) guard.current = null; };
  }, []);

  const resolveRoute = useEffectEvent((hash: string) => resolveLessonRoute(hash, sessionLanguage));
  const commitRoute = useEffectEvent((hash: string) => {
    const target = resolveRoute(hash);
    if (target !== modeRef.current && !signOutPending.current) void sounds.play(target ? 'navigate' : 'back');
    if (!modeRef.current) catalogScroll.current = window.scrollY;
    // Overlap the authorized request with the route render, including the loading notice.
    setArrival(target && settingsReady && sessionServices
      ? beginLessonEntry(sessionServices, target, sessionLanguage) : undefined);
    modeRef.current = target;
    setNavigationError(''); setMode(target);
    if (target && settingsReady && target !== settings.preferredMode) persistSettings({ ...settings, preferredMode: target });
  });
  useLayoutEffect(() => {
    if (previousMode.current === mode) return;
    previousMode.current = mode;
    document.getElementById('lesson')?.focus({ preventScroll: true });
    window.scrollTo(0, mode ? 0 : catalogScroll.current);
  }, [mode]);
  const authorizeRoute = useEffectEvent(async (hash: string) => {
    if (signOutPending.current && (!logoutNavigation.current || hash !== '#/')) return null;
    setNavigationError('');
    if (!modeRef.current) return hash;
    setPendingDestination(hash);
    try {
      // A quick second tap can arrive while entry is in flight. Wait for its
      // success or failure handler before saving or switching the active session.
      if (sessionServices && !guard.current) await new Promise<void>(resolve => { exitReady.current = resolve; });
      if (guard.current) {
        lastDestination.current = hash;
        return await guard.current(hash);
      }
      if (sessionServices || requireExitRegistration) { setNavigationError('Please wait until your lesson is ready to close.'); return null; }
      return hash;
    } finally { setPendingDestination(null); }
  });
  useEffect(() => {
    if (!settingsReady) return;
    const routing = createRootNavigator(window, commitRoute, authorizeRoute, () => setNavigationError('Your lesson is still open. Please try leaving again.'), resolveRoute);
    navigator.current = routing;
    return () => { routing.dispose(); navigator.current = null; exitReady.current?.(); exitReady.current = null; };
  }, [settingsReady]);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      document.documentElement.dataset.theme = settings.theme === 'system' ? (query.matches ? 'dark' : 'light') : settings.theme;
    };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [settings.theme]);
  useEffect(() => {
    setDocumentIcon(settings.appIcon);
  }, [settings.appIcon]);
  // Leaving the learner's workspace must also clear their tab icon.
  useEffect(() => () => setDocumentIcon(DEFAULT_SETTINGS.appIcon), []);

  function persistSettings(next: LearnerSettings) {
    if (next.learningLanguage === 'en' && next.preferredMode === 'situations') next = { ...next, preferredMode: 'verb-image' };
    if (accountSettings.current) { accountSettings.current.update(next); return; }
    setSettings(next);
    setNotice(saveSettings(next, browserStorage()) ? 'Preferences saved on this device.' : 'Preferences changed for this visit. Device storage is unavailable.');
  }
  async function updateSettings(next: LearnerSettings) {
    if (languageSwitchPending.current) return;
    if (next.learningLanguage !== settings.learningLanguage && modeRef.current) {
      languageSwitchPending.current = true;
      setSettingsOpen(false);
      try {
        const exited = await navigator.current?.request('#/');
        if (!exited || modeRef.current) return;
        setSessionLanguage(next.learningLanguage);
        const latest = accountSettings.current?.getSnapshot().settings ?? settings;
        persistSettings({ ...latest, learningLanguage: next.learningLanguage, sentenceTense: next.sentenceTense });
        setResumeLearning(true);
        setSettingsOpen(true);
      } finally { languageSwitchPending.current = false; }
      return;
    }
    persistSettings(next);
  }
  useEffect(() => {
    if (!settingsReady || !mode) { setSessionLanguage(settings.learningLanguage); return; }
    // A preference synced from another device must not replace a mounted curriculum.
    if (settings.learningLanguage !== sessionLanguage && !languageSwitchPending.current) {
      languageSwitchPending.current = true;
      void navigator.current?.request('#/').finally(() => { languageSwitchPending.current = false; });
    }
  }, [settings.learningLanguage, settingsReady, mode, sessionLanguage]);
  const learningSettings = mode ? { ...settings, learningLanguage: sessionLanguage } : settings;
  const language = learningSettings.learningLanguage;
  const french = language === 'fr';
  const pt = language === 'pt';
  useLayoutEffect(() => {
    if (language === 'en') return;
    const previous = { title: document.title, lang: document.documentElement.lang };
    document.documentElement.lang = languageTags[language];
    document.title = pt ? 'Prática de português' : 'Pratique du français';
    return () => {
      document.title = previous.title;
      document.documentElement.lang = previous.lang;
    };
  }, [language, pt]);
  const preferencesLabel = pt ? 'Preferências' : french ? 'Préférences' : 'Preferences';
  const hasProfile = Boolean(account || accountEmail);
  async function signOut() {
    if (!onSignOut || signOutPending.current) return;
    signOutPending.current = true; setSigningOut(true); setNavigationError('');
    setSettingsOpen(false);
    try {
      // Use the same explicit close/flush guard as All lessons before revoking the cookie.
      if (modeRef.current) {
        logoutNavigation.current = true;
        const exited = await navigator.current?.request('#/');
        logoutNavigation.current = false;
        if (!exited || modeRef.current) return;
      }
      await onSignOut();
    } catch { setNavigationError('Could not sign out. Please try again.'); }
    finally { logoutNavigation.current = false; signOutPending.current = false; setSigningOut(false); }
  }

  if (!settingsReady) return <LoadingStatus variant="page">{pt ? 'Carregando preferências…' : french ? 'Chargement des préférences…' : 'Loading preferences…'}</LoadingStatus>;
  return <InterfaceSounds.Provider value={sounds}>
    <ReadAloudProvider voice={reading} situation={situation} speed={speed} preferencesOpen={settingsOpen} language={learningSettings.learningLanguage}>
    <RootExitRegistration.Provider value={registerExit}><div className="app-shell" lang={languageTags[language]} data-lesson={mode || undefined} onClickCapture={event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#/"]') : null;
    if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
    if (signOutPending.current) { event.preventDefault(); return; }
    event.preventDefault(); void navigator.current?.request(anchor.hash);
  }}>
    <a href="#lesson" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('lesson')?.focus(); }}>{pt ? 'Ir para a lição' : french ? 'Aller à la leçon' : 'Skip to lesson'}</a>
    <header className="app-header">
      <a className="brand" href="#/" aria-label={pt ? 'Prática de português – Início' : french ? 'Pratique du français – Accueil' : "English practice home"}>
        <BrandMark icon={settings.appIcon} /><span>{pt ? 'Prática de português' : french ? 'Pratique du français' : 'English practice'}</span>
      </a>
      <div className="app-header-actions">
        <div ref={setVoiceStatusTarget} className="header-voice-status" />
        <button id="profile-preferences" className="profile-avatar" aria-label={preferencesLabel} title={preferencesLabel}
          aria-haspopup="dialog" aria-expanded={settingsOpen} onClick={() => { void sounds.play('navigate'); setResumeLearning(false); setSettingsOpen(true); }}>
          {account?.image ? <img src={account.image} alt="" /> : hasProfile
            ? <span aria-hidden="true" className="avatar-default" />
            : <Icon name="settings" />}
        </button>
      </div>
    </header>
    {navigationError && <Notice tone="error" className="navigation-error" actions={<>
      {navigationError === 'Could not sign out. Please try again.' && <button type="button" className="quiet-button" onClick={() => void signOut()}>
        {pt ? 'Tentar sair de novo' : french ? 'Réessayer de se déconnecter' : 'Retry sign out'}</button>}
      <button type="button" className="quiet-button" onClick={() => setNavigationError('')}>{pt ? 'Fechar' : french ? 'Fermer' : 'Dismiss'}</button>
    </>}>{pt ? (navigationError === 'Could not sign out. Please try again.' ? 'Não foi possível sair da conta. Tente novamente.'
      : navigationError === 'Please wait until your lesson is ready to close.' ? 'Aguarde um momento antes de sair da lição.'
      : 'Sua lição continua aberta. Tente sair novamente.') : !french ? navigationError
      : navigationError === 'Could not sign out. Please try again.' ? 'Impossible de te déconnecter. Réessaie.'
      : navigationError === 'Please wait until your lesson is ready to close.' ? 'Patiente un instant avant de quitter la leçon.'
      : 'Ta leçon est toujours ouverte. Essaie à nouveau de la quitter.'}</Notice>}
    <main id="lesson" tabIndex={-1}>
      {mode ? <>
        <LessonNavigation mode={mode} language={sessionLanguage} pending={pendingDestination} onPrepare={sessionServices?.loadLesson} />
        <LessonToolsVisible.Provider value={false}>{sessionServices ?
          <PersistedLesson key={`${sessionServices.actorId}:${sessionLanguage}:${mode}`} mode={mode} services={sessionServices} arrival={arrival} settings={learningSettings}
            onRetryExit={() => { void navigator.current?.request(lastDestination.current); }}
            tutorVoice={tutorVoice} preferencesOpen={settingsOpen} voiceStatusTarget={voiceStatusTarget} renderLesson={renderLesson}
            fallback={lessons[mode] ?? <p>{pt ? 'Esta lição não está disponível.' : french ? 'Cette leçon est indisponible.' : 'This lesson is unavailable.'}</p>} /> :
          <Suspense fallback={<LoadingStatus variant="lesson">{pt ? 'Abrindo lição…' : french ? 'Ouverture de la leçon…' : 'Opening lesson…'}</LoadingStatus>}>
            <StandaloneLesson key={`${sessionLanguage}:${mode}`} mode={mode} settings={learningSettings} tutorVoice={tutorVoice} preferencesOpen={settingsOpen} voiceStatusTarget={voiceStatusTarget}
              renderLesson={renderLesson} fallback={lessons[mode] ?? <p>{pt ? 'Esta lição não está disponível.' : french ? 'Cette leçon est indisponible.' : 'This lesson is unavailable.'}</p>} />
          </Suspense>}</LessonToolsVisible.Provider>
      </> : <LessonCatalog language={learningSettings.learningLanguage} name={account?.name} userId={account?.id ?? sessionServices?.actorId} signingOut={signingOut}
        progress={homeProgress ?? (sessionServices?.current && <CurrentPractice userId={sessionServices.actorId}
          key={learningSettings.learningLanguage} language={learningSettings.learningLanguage} current={sessionServices.current} />)}
        preferredMode={learningSettings.preferredMode} onPrepare={sessionServices?.loadLesson}>
        {homeContent}
      </LessonCatalog>}
    </main>
    {settingsOpen && <Preferences settings={settings} onChange={updateSettings} onClose={() => { void sounds.play('back'); setSettingsOpen(false); }} notice={notice}
      resumeLearning={resumeLearning} syncFailed={syncFailed} onRetrySync={() => accountSettings.current?.sync() ?? Promise.resolve()}
      profile={typeof profileSettings === 'function' ? profileSettings(settings.learningLanguage) : profileSettings}
      onSignOut={onSignOut ? () => void signOut() : undefined} signingOut={signingOut} />}
  </div></RootExitRegistration.Provider>
  </ReadAloudProvider></InterfaceSounds.Provider>;
}
