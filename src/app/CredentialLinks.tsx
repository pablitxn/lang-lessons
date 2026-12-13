import { Icon } from '../ui/Icon';
import { BrandMark } from '../ui/BrandMark';
import { LoadingStatus } from '../ui/LoadingStatus';
import { Notice } from '../ui/Notice';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import './credentials.css';

type Json = (path: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>;
type IssuedLink = { link: string; expiresAt: string };

/** Keep copy feedback scoped to the visible link, including delayed clipboard results. */
function PrivateLink({ issued, email, onDismiss }: { issued: IssuedLink; email: string | undefined; onDismiss(): void }) {
  const [copy, setCopy] = useState<'idle' | 'pending' | 'copied' | 'manual'>('idle');
  const input = useRef<HTMLInputElement>(null);
  async function copyLink() {
    setCopy('pending');
    try {
      await navigator.clipboard.writeText(issued.link);
      setCopy('copied');
    } catch {
      setCopy('manual');
      input.current?.focus();
      input.current?.select();
    }
  }
  return <div className="credential-link-result">
    <p role="status"><strong>Link ready{email ? ` for ${email}` : ''}.</strong> Send it privately. No email was sent.</p>
    <p className="p3-field-help">Expires <time dateTime={issued.expiresAt}>{new Date(issued.expiresAt).toLocaleString()}</time>. It works once. A new link replaces this one.</p>
    <label>Private credential link<input ref={input} readOnly value={issued.link} onFocus={event => event.currentTarget.select()} /></label>
    <div className="credential-buttons">
      <button className="p3-primary-button" type="button" disabled={copy === 'pending'} onClick={() => void copyLink()}>
        {copy === 'copied' ? <><Icon name="check" size={18} />Copied</> : copy === 'pending' ? 'Copying…' : 'Copy private link'}
      </button>
      <button className="p3-secondary-button" type="button" onClick={onDismiss}>Dismiss link</button>
    </div>
    {copy === 'copied' && <span className="sr-only" role="status">Private link copied.</span>}
    {copy === 'manual' && <Notice tone="warning" role="alert">Copy is unavailable. Select the link above and copy it manually.</Notice>}
  </div>;
}

export function CredentialLinkActions({ userId, email, credentialStatus, disabled, json }: {
  userId: string; email?: string | undefined; credentialStatus?: 'ready' | 'setup-required' | undefined; disabled: boolean; json: Json;
}) {
  const [issued, setIssued] = useState<IssuedLink | null>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState<'setup' | 'reset' | null>(null);
  const current = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  async function issue(purpose: 'setup' | 'reset', button: HTMLButtonElement) {
    if (current.current) return;
    trigger.current = button;
    const controller = new AbortController(); current.current = controller; setBusy(purpose); setIssued(null); setError('');
    try {
      const result = await json('/api/learning/credential-links/issue', { userId, purpose }, controller.signal) as { link: string; expiresAt: string };
      const url = new URL(result.link);
      if (url.origin !== location.origin || url.pathname !== '/account/credentials' || !/^#token=[A-Za-z0-9_-]{43}$/.test(url.hash) || !Number.isFinite(Date.parse(result.expiresAt))) throw new Error();
      if (!controller.signal.aborted) setIssued(result);
    } catch { if (!controller.signal.aborted) setError('Link could not be issued. Check account status and choose setup for a new account or reset for an existing password. If the response was lost, explicitly issue a new link to replace it.'); }
    finally { if (current.current === controller) { current.current = null; if (!controller.signal.aborted) setBusy(null); } }
  }
  return <section className="credential-actions" aria-label={`Credential links for ${email ?? 'this account'}`}>
    <h3>Sign-in access</h3>
    <p className="p3-field-help">{disabled ? 'Reactivate this account before preparing access.' : credentialStatus === 'ready'
      ? 'This account has a password. Use its email and password on the sign-in page.'
      : 'Create a private setup link so this person can choose a password, then sign in with their email.'}</p>
    <div className="credential-buttons" aria-busy={busy !== null}>
      {credentialStatus !== 'ready' && <button className="p3-secondary-button" type="button" disabled={disabled || !!busy} onClick={event => void issue('setup', event.currentTarget)}>{busy === 'setup' ? 'Preparing link…' : 'Create setup link'}</button>}
      {credentialStatus !== 'setup-required' && <button className="p3-secondary-button" type="button" disabled={disabled || !!busy} onClick={event => void issue('reset', event.currentTarget)}>{busy === 'reset' ? 'Preparing link…' : 'Create password reset link'}</button>}
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {issued && <PrivateLink issued={issued} email={email} onDismiss={() => { setIssued(null); trigger.current?.focus(); }} />}
  </section>;
}

/** Token arrives only from the fragment cleared in main.tsx, never from storage or query parameters. */
export function CredentialRedemption({ token }: { token: string | null }) {
  const [password, setPassword] = useState(''); const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [error, setError] = useState('');
  const [policy, setPolicy] = useState<{ min: number; max: number } | null>(null);
  const [policyAttempt, setPolicyAttempt] = useState(0);
  const [policyFailed, setPolicyFailed] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const confirmField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const returnLink = useRef<HTMLAnchorElement>(null);
  const policyId = useId(); const mismatchId = useId();
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void fetch('/api/learning/credential-links/policy', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error(); const value = await response.json();
      if (!Number.isSafeInteger(value.min) || !Number.isSafeInteger(value.max) || value.min < 1 || value.max < value.min || value.max > 1024) throw new Error();
      if (!controller.signal.aborted) setPolicy(value);
    }).catch(() => { if (!controller.signal.aborted) setPolicyFailed(true); });
    return () => controller.abort();
  }, [token, policyAttempt]);
  useEffect(() => {
    if (done) returnLink.current?.focus();
    else if (policyAttempt > 0 && policy) passwordField.current?.focus();
  }, [policyAttempt, policy, done]);
  const secret = useRef(token); const current = useRef<AbortController | null>(null);
  useEffect(() => () => { current.current?.abort(); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy || current.current || !secret.current || !policy) return;
    if (password !== confirmation) { setMismatch(true); confirmField.current?.focus(); return; }
    const controller = new AbortController(); current.current = controller; setBusy(true); setError('');
    try {
      const response = await fetch('/api/learning/credential-links/redeem', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: secret.current, password }), signal: controller.signal });
      if (!response.ok) throw new Error();
      secret.current = null; setDone(true);
    } catch { if (!controller.signal.aborted) setError('The link could not be used. It may have expired, been replaced or already been used. Try signing in, or ask an administrator for a new link.'); }
    finally {
      if (current.current === controller) current.current = null;
      if (!controller.signal.aborted) { setPassword(''); setConfirmation(''); setBusy(false); }
    }
  }
  return <main className="p3-accounts credential-page">
    <div className="credential-card">
      <a className="brand" href="/"><BrandMark />Lang Lessons</a>
      <h1>{done ? 'You’re all set.' : !secret.current ? 'Request a new link' : 'Set your password'}</h1>
      {done ? <>
        <Notice tone="success">Password saved. Existing sessions have been signed out.</Notice>
        <p>Sign in with your email and the password you just chose.</p>
      </> : !secret.current ?
        <Notice tone="error">This link is missing or invalid. Ask your administrator for a new setup or reset link.</Notice>
      : policyFailed ?
        <Notice tone="error" actions={<button type="button" onClick={() => { setPolicyFailed(false); setPolicyAttempt(value => value + 1); }}>Try again</button>}>
          We couldn’t load the password requirements. Check your connection and try again here.
        </Notice>
      : !policy ? <LoadingStatus>Checking password requirements…</LoadingStatus>
      : <form aria-busy={busy} onSubmit={event => void submit(event)} onInput={() => { setMismatch(false); setError(''); }}>
          <p id={policyId}>Use {policy.min}–{policy.max} characters. This link works once.</p>
          <label>New password
            <input ref={passwordField} type="password" autoComplete="new-password" enterKeyHint="next" minLength={policy.min} maxLength={policy.max}
              aria-describedby={policyId} required disabled={busy} value={password} onChange={event => setPassword(event.target.value)} />
          </label>
          <label>Confirm password
            <input ref={confirmField} type="password" autoComplete="new-password" enterKeyHint="done" aria-invalid={mismatch} aria-describedby={mismatch ? mismatchId : undefined}
              required disabled={busy} value={confirmation} onChange={event => setConfirmation(event.target.value)} />
          </label>
          {mismatch && <Notice id={mismatchId} tone="error">Passwords do not match. Enter the same password in both fields.</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          <button type="submit" className="p3-primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
        </form>}
      <a ref={returnLink} className="credential-return" href="/">Return to sign in <Icon name="arrowRight" size={18} /></a>
    </div>
  </main>;
}
