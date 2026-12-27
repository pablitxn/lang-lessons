import { CredentialLinkActions } from './CredentialLinks';
import { LoadingStatus } from '../ui/LoadingStatus';
import { BrandMark } from '../ui/BrandMark';
import { Notice } from '../ui/Notice';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StudentApplication } from './StudentApplication';
import { createLessonLoader, type LessonFactory } from './lesson-assets';
import type { PersistedSessionServices, SessionProgressBinding } from './PersistedLesson';
import { AccountShell, type AccountState } from '../features/accounts/AccountShell';
import { ProfileSettings } from '../features/accounts/ProfileSettings';
import { ApplicationRequestError, createApplicationClient } from '../platform/application-client';
import type { AccountSettingsApi } from '../platform/account-settings';
import { createIssuedProgressSender } from '../foundation/issued-progress';
import type { CurrentUser, PracticeEvent, ProgressBatchResult } from '../contracts';
export type DurableProgressFactory = (actorId: string, sessionId: string, send: (events: readonly PracticeEvent[]) => Promise<ProgressBatchResult>) => SessionProgressBinding | Promise<SessionProgressBinding>;

function PanelUnavailable() {
  return <Notice tone="error" actions={<button className="quiet-button" onClick={() => location.reload()}>Reload page</button>}>
    This page could not be loaded. Check your connection and reload the page.
  </Notice>;
}
const AdminUsers = lazy(() => import('../features/administration')
  .then(module => ({ default: module.AdminUsers })).catch(() => ({ default: PanelUnavailable })));
const ProfessorStudents = lazy(() => import('../features/professor')
  .then(module => ({ default: module.ProfessorStudents })).catch(() => ({ default: PanelUnavailable })));

/** A configured server activates the real account path. Missing policy never becomes an auth grant. */
export function LearningApplication({ loadLesson, progressFactory }: { loadLesson: LessonFactory; progressFactory?: DurableProgressFactory }) {
  const [enabled, setEnabled] = useState<boolean | 'failed' | null>(null);
  const [configAttempt, setConfigAttempt] = useState(0);
  const [state, setState] = useState<AccountState & { preferences?: AccountSettingsApi }>({ status: 'loading' });
  const authEpoch = useRef(0);
  const localStudentLogin = useRef(false);
  const authenticationGeneration = useRef(0);
  const logoutActive = useRef(false);
  const [signingOut, setSigningOut] = useState(false);
  const client = useMemo(() => createApplicationClient(fetch, () => {
    authenticationGeneration.current++; authEpoch.current++; setState({ status: 'anonymous' });
  }, () => authenticationGeneration.current), []);
  const refresh = useCallback(async () => {
    if (logoutActive.current) return;
    const epoch = ++authEpoch.current;
    try {
      const account = await client.openAccount();
      if (epoch === authEpoch.current && !logoutActive.current) setState({ status: 'authenticated', ...account });
    }
    catch (error) { if (epoch === authEpoch.current && !logoutActive.current) setState({ status: error instanceof ApplicationRequestError && error.status === 401 ? 'anonymous' : 'error' }); }
  }, [client]);
  const signOut = useCallback(async () => {
    if (logoutActive.current) return;
    logoutActive.current = true; setSigningOut(true);
    authenticationGeneration.current++; authEpoch.current++;
    try {
      await client.signOut();
      authenticationGeneration.current++; authEpoch.current++;
      history.replaceState(null, '', import.meta.env.DEV && localStudentLogin.current ? '/?manualLogin' : '/');
      setState({ status: 'anonymous' });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[autocomplete="username"]')?.focus());
    } finally { logoutActive.current = false; setSigningOut(false); }
  }, [client]);
  useEffect(() => {
    let alive = true;
    void client.json('/api/learning/config').then(async value => {
      if (!value || typeof value !== 'object' || !('accountsEnabled' in value) || typeof value.accountsEnabled !== 'boolean') throw new Error('Invalid configuration');
      if (!alive) return;
      setEnabled(value.accountsEnabled);
      if (!value.accountsEnabled) return;
      if (import.meta.env.DEV) {
        localStudentLogin.current = 'localStudentLogin' in value && value.localStudentLogin === true;
        if (localStudentLogin.current && !new URLSearchParams(location.search).has('manualLogin')) {
          // A failed local sign-in falls back to the regular account check and login form.
          await client.json('/api/auth/local-student', {}).catch(() => undefined);
        }
      }
      if (alive) void refresh();
    }).catch(() => { if (alive) setEnabled('failed'); });
    return () => { alive = false; };
  }, [client, refresh, configAttempt]);
  const user = state.status === 'authenticated' ? state.user : null;
  const updateProfile = useCallback((next: CurrentUser) => {
    setState(previous => previous.status === 'authenticated' && previous.user.id === next.id
      ? { ...previous, user: { ...previous.user, ...(next.name !== undefined ? { name: next.name } : {}), ...(next.image !== undefined ? { image: next.image } : {}) } } : previous);
  }, []);
  const currentActor = useRef<string | null>(null); currentActor.current = user?.id ?? null;
  const services = useMemo<PersistedSessionServices | undefined>(() => user ? {
    actorId: user.id, commands: client.commands, enter: input => client.practice.enter(input, !progressFactory), current: client.practice.current,
    loadLesson: createLessonLoader(async (mode, language, preparePicture) => {
      // Fetch the store alongside the renderer. Only bind it after session validation.
      const [renderer] = await Promise.all([
        loadLesson(mode, language, preparePicture), import('./LessonSession'), progressFactory ? undefined : import('./browser-progress'),
      ]);
      return renderer;
    }),
    reconcileClose: sessionId => client.recovery.reconcile(sessionId, 'finalize', new AbortController().signal).then(() => {}),
    reconcileStart: (sessionId, operationId) => client.recovery.reconcile(sessionId, 'resume', AbortSignal.timeout(10000), operationId),
    reportCall: async (segment, intervals) => { await client.json('/api/learning/usage/client-call', { segment, intervals }, AbortSignal.timeout(5000)); },
    ...(!progressFactory && { prepareSnapshots: async () => {
      const { createIndexedDbWrittenSnapshotStore } = await import('../features/progress/written-snapshot-store');
      const snapshots = createIndexedDbWrittenSnapshotStore();
      await snapshots.prepare();
      return snapshots;
    } }),
    progress: async (sessionId, mode, language, writtenStreamId, snapshots) => {
      const send = createIssuedProgressSender({ issue: client.issue, send: client.send });
      if (progressFactory) return progressFactory(user.id, sessionId, send);
      const { createBrowserProgressBinding } = await import('./browser-progress');
      return createBrowserProgressBinding({
        actorId: user.id, sessionId, language: language ?? 'en', ...(mode ? { mode } : {}), send, usage: client.usage, writtenStreamId, snapshots,
        readFence: () => client.readFence(sessionId),
        isCurrentUser: () => currentActor.current === user.id,
      });
    },
  } : undefined, [user?.id, client, loadLesson, progressFactory]);
  if (enabled === false || enabled === 'failed') return <main className="p3-accounts">
    <div className="p3-account-notice">
      <div className="p3-login-brand"><BrandMark />Lang Lessons</div>
      <h1>Practice is unavailable</h1>
      <Notice tone="error" actions={<button type="button" className="p3-primary-button" onClick={() => {
        setEnabled(null); setConfigAttempt(value => value + 1);
      }}>Try again</button>}>
        {enabled === false ? 'The account service is unavailable. Practice cannot open until it is configured.'
          : 'We couldn’t reach Lang Lessons. Check your connection and try again.'}
      </Notice>
    </div>
  </main>;
  if (enabled === null || state.status === 'loading') return <LoadingStatus variant="page">
    {enabled === null ? 'Opening Lang Lessons…' : 'Checking your account…'}
  </LoadingStatus>;
  if (signingOut && !user) return <LoadingStatus variant="page">Signing out…</LoadingStatus>;
  if (user?.role === 'student' && services) return <StudentApplication user={user} key={JSON.stringify([user.id, user.role, user.capabilities])}
    services={services} preferences={state.preferences ?? client.preferences} client={client} onSignOut={signOut} onProfileUpdated={updateProfile} />;
  return <AccountShell state={state} loginApi={client.login} onSignOut={signOut}
    onRetry={() => { setState({ status: 'loading' }); void refresh(); }}
    profileSettings={user ? <ProfileSettings user={user} onSave={client.profile.update} onUpdated={updateProfile} /> : undefined} onAuthenticated={next => { authenticationGeneration.current++; authEpoch.current++; setState({ status: 'authenticated', user: next }); }}>
    <div inert={signingOut}>
      <Suspense fallback={<LoadingStatus>Loading…</LoadingStatus>}>
        {user?.role === 'administrator' ? <AdminUsers key={JSON.stringify(user)} user={user} capability="users:list" api={client.administration}
          credentialActions={target => <CredentialLinkActions key={target.id} userId={target.id} email={target.email}
            credentialStatus={target.credentialStatus} disabled={target.disabled} json={client.json} />}
          managementApi={client.management}
          managementCapabilities={{ create: 'users:manage', changeRole: 'users:manage', deactivate: 'users:manage', reactivate: 'users:manage' }}
          onAccountChanged={() => { void refresh(); }} />
          : user?.role === 'professor' ? <ProfessorStudents key={JSON.stringify(user)} user={user}
              listCapability="students:list" progressCapability="students:feedback:read" api={client.professor} />
          : <p role="status">Practice synchronization is unavailable. Your saved work has not been discarded.</p>}
      </Suspense>
    </div>
  </AccountShell>;
}
