import { Icon } from '../../ui/Icon';
import { BrandMark } from '../../ui/BrandMark';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { Notice } from '../../ui/Notice';
import { useEffect, useId, useRef, useState, type ReactNode, type FormEvent } from 'react';
import type { CurrentUser, Role } from '../../contracts';
import './accounts.css';

export interface LoginApi {
  /** Adapter owns cookie transport and validation; credentials are never persisted here. */
  login(credentials: { email: string; password: string }, signal: AbortSignal): Promise<CurrentUser | null>;
}
export type AccountState = { status: 'loading' | 'error' | 'anonymous' } | { status: 'authenticated'; user: CurrentUser };
const roleLabels: Record<Role, string> = { student: 'Student', professor: 'Teacher', administrator: 'Administrator' };

export function AccountShell({ state, loginApi = null, onAuthenticated, onSignOut, onRetry, profileSettings, children }: {
  state: AccountState;
  loginApi?: LoginApi | null;
  onAuthenticated: (user: CurrentUser) => void;
  onSignOut?: () => Promise<void>;
  onRetry?: () => void;
  profileSettings?: ReactNode;
  children: ReactNode;
}) {
  const teacher = state.status === 'authenticated' && state.user.role === 'professor';
  return <section className={teacher ? 'p3-accounts p3-teacher-shell app-shell' : 'p3-accounts'} aria-label="Account">
    {state.status === 'loading' ? <LoadingStatus variant="page">Checking your account…</LoadingStatus>
      : state.status === 'error' ? <div className="p3-account-notice">
          <div className="p3-login-brand"><BrandMark />Lang Lessons</div>
          <h1>We couldn’t open your account.</h1>
          <Notice tone="error" actions={<button type="button" className="p3-primary-button" onClick={onRetry ?? (() => window.location.reload())}>
            {onRetry ? 'Try again' : 'Reload page'}
          </button>}>Check your connection and try again.</Notice>
        </div>
        : state.status === 'authenticated' ? <><SignedInHeader key={state.user.id} user={state.user} onSignOut={onSignOut} profileSettings={profileSettings} />{children}</>
          : <LoginForm key={loginApi ? 'bound' : 'unbound'} api={loginApi} onAuthenticated={onAuthenticated} />}
  </section>;
}

function SignedInHeader({ user, onSignOut, profileSettings }: { user: CurrentUser; onSignOut: (() => Promise<void>) | undefined; profileSettings?: ReactNode }) {
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function signOut() {
    if (!onSignOut || active.current) return;
    active.current = true; setPending(true); setFailed(false);
    try { await onSignOut(); }
    catch { if (mounted.current) setFailed(true); }
    finally { active.current = false; if (mounted.current) setPending(false); }
  }
  const name = user.name?.trim() || roleLabels[user.role];
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return <><header className="p3-account-header">
    {user.role === 'professor' && <div className="brand"><BrandMark />Lang Lessons</div>}
    <div className="p3-account-identity"><div>
      {(user.name?.trim() || user.role !== 'professor') && <p className="p3-account-email">{user.name?.trim() || 'English practice'}</p>}
      <span className="p3-role-label">{roleLabels[user.role]}</span>
    </div></div>
    <button className="p3-profile-button" type="button" aria-label="Preferences" title="Preferences" aria-haspopup="dialog" aria-expanded={preferencesOpen} onClick={() => setPreferencesOpen(true)}>
      {user.image ? <img src={user.image} alt="" /> : <span aria-hidden="true">{initials}</span>}
    </button>
  </header>{preferencesOpen && <AccountPreferences onClose={() => setPreferencesOpen(false)}>
    <h3>Profile</h3>
    {profileSettings ?? <div className="p3-profile-summary"><p>{name}</p>{user.email && <p>{user.email}</p>}</div>}
    {onSignOut && <div className="p3-profile-sign-out"><button className="p3-secondary-button" type="button" disabled={pending} aria-busy={pending} onClick={() => void signOut()}>
      <Icon name="signOut" size={22} />{pending ? 'Signing out…' : 'Sign out'}
    </button></div>}
    {failed && <Notice tone="error">We couldn’t confirm sign-out. Your account is still open here. Please try again.</Notice>}
  </AccountPreferences>}</>;
}

function AccountPreferences({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element?.showModal(); document.body.style.overflow = 'hidden';
    return () => {
      element?.close(); document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="p3-account-preferences" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="p3-preferences-heading"><h2 id={titleId}>Preferences</h2><button type="button" className="p3-secondary-button p3-preferences-close" aria-label="Close preferences" onClick={onClose}>
      <Icon name="close" size={20} />
    </button></div>
    {children}
  </dialog>;
}

function LoginForm({ api, onAuthenticated }: { api: LoginApi | null; onAuthenticated: (user: CurrentUser) => void }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<false | 'credentials' | 'busy'>(false);
  const [showPassword, setShowPassword] = useState(false);
  const active = useRef<AbortController | null>(null);
  const error = useRef<HTMLParagraphElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const errorId = useId();
  useEffect(() => {
    setPending(false); setFailed(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [api]);
  useEffect(() => { if (failed) error.current?.focus(); }, [failed]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!api || active.current) return;
    const data = new FormData(event.currentTarget);
    const controller = new AbortController();
    active.current = controller;
    setPending(true); setFailed(false);
    try {
      const result = await api.login({ email: String(data.get('email')).trim(), password: String(data.get('password')) }, controller.signal);
      if (controller.signal.aborted) return;
      if (password.current) password.current.value = '';
      setShowPassword(false);
      if (result) onAuthenticated(result); else setFailed('credentials');
    } catch (reason) {
      if (!controller.signal.aborted) {
        if (password.current) password.current.value = '';
        setShowPassword(false);
        setFailed(reason instanceof Error && 'status' in reason && reason.status === 429 ? 'busy' : 'credentials');
      }
    } finally { if (active.current === controller) { active.current = null; setPending(false); } }
  }
  return <div className="p3-login-layout">
    <aside className="p3-login-welcome" aria-label="Welcome to Lang Lessons">
      <div className="p3-login-brand"><BrandMark />Lang Lessons</div>
      <h2>Practice <br /><em>at your pace.</em></h2>
      <div className="p3-login-cards" aria-hidden="true">
        <div lang="en"><span>English</span>Hello.</div>
        <div lang="fr"><span>Français</span>Bonjour.</div>
        <svg viewBox="0 0 42 39" stroke="currentColor" fill="none" strokeLinecap="round" strokeWidth="3.5">
          <path d="M5 18 9 2m6 22 15-15m-4 25 13-1"/>
        </svg>
      </div>
    </aside>
    <div className="p3-login-panel">
      <h1>Welcome back.</h1>
      <p className="p3-login-intro">Sign in with your email and password.</p>
      {!api ? <Notice>Sign-in is not available yet.</Notice> : <form className="p3-login-form" onSubmit={submit} aria-busy={pending} onInput={() => setFailed(false)}>
        {failed && <p id={errorId} className="p3-form-error" role="alert" ref={error} tabIndex={-1}>
          {failed === 'busy' ? 'Too many sign-in requests. Please wait a minute and try again.'
            : 'Sign-in failed. Check your email and password, or ask your administrator for a password setup or reset link.'}
        </p>}
        <label>Email<input name="email" type="email" autoComplete="username" placeholder="you@example.com" required disabled={pending} autoCapitalize="none" spellCheck={false}
          enterKeyHint="next" aria-describedby={failed ? errorId : undefined} /></label>
        <label htmlFor="p3-login-password">Password</label>
        <div className="p3-password-input"><input ref={password} id="p3-login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Your password" required disabled={pending}
          enterKeyHint="go" autoCapitalize="none" spellCheck={false} aria-describedby={failed ? errorId : undefined} />
          <button type="button" className="p3-password-toggle" aria-controls="p3-login-password" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} disabled={pending} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Hide' : 'Show'}</button></div>
        <button className="p3-primary-button p3-sign-in" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}<Icon name={pending ? 'pending' : 'arrowRight'} size={21} /></button>
      </form>}
      <div className="p3-login-help"><h2>First time here?</h2><p>Ask your administrator for a setup link to choose your password.</p>
        <details><summary>Forgot your password?<Icon name="chevronDown" size={18} /></summary><p>Ask your administrator for a password reset link. They’ll share it with you directly.</p></details>
      </div>
    </div>
  </div>;
}
