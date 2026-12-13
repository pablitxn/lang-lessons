import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CurrentUser, PublicUser } from '../../contracts';
import { hasCapability, type Page, type ReadResult } from '../accounts/access';
import { ReadPanel } from '../accounts/ReadPanel';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';
import { changeDescription, CreateUserForm, UserActions } from './ManagementControls';
import { accountLabel, roleLabels, roleDescriptions, managementMessages, unboundManagement, type ManagedUser, type ManagementCapabilities, type UserChange, type UserManagementApi } from './management';
import './administration.css';

type Feedback = { tone: 'error' | 'success' | 'warning'; text: string };
type AccountFilter = 'all' | 'active' | 'setup' | 'inactive';

function matchesStatus(user: PublicUser | ManagedUser, filter: AccountFilter) {
  if (filter === 'all') return true;
  if (!('disabled' in user)) return false;
  if (filter === 'setup') return user.credentialStatus === 'setup-required';
  return filter === 'inactive' ? user.disabled : !user.disabled;
}

export interface AdminUsersApi { listUsers(cursor: string | null, signal: AbortSignal): Promise<ReadResult<Page<PublicUser | ManagedUser>>> }
export function AdminUsers({ user, capability = null, api = null, managementApi = null, managementCapabilities = unboundManagement, onAccountChanged, credentialActions }: {
  user: CurrentUser | null; capability?: string | null; api?: AdminUsersApi | null;
  managementApi?: UserManagementApi | null; managementCapabilities?: ManagementCapabilities;
  /** Root refreshes current actor/grants after a successful mutation, including self changes. */
  onAccountChanged?: () => void;
  credentialActions?: (user: ManagedUser) => ReactNode;
}) {
  return <section className="p3-admin"><header className="p3-admin-heading"><span className="p3-eyebrow">Administration</span><h1>People &amp; access</h1></header>
    {!hasCapability(user, capability) ? <Notice tone="error">Access denied.</Notice> : !api || !user ? <Notice>User management is not available yet.</Notice> :
      <UserList key={JSON.stringify([user, capability, managementCapabilities])} actor={user} api={api} managementApi={managementApi} capabilities={managementCapabilities} onAccountChanged={onAccountChanged} credentialActions={credentialActions} />}
    <p className="p3-admin-footer">Accounts are created by an administrator. Deactivating an account keeps its learning records.</p></section>;
}
function UserList({ actor, api, managementApi, capabilities, onAccountChanged, credentialActions }: {
  actor: CurrentUser; api: AdminUsersApi; managementApi: UserManagementApi | null; capabilities: ManagementCapabilities; credentialActions: ((user: ManagedUser) => ReactNode) | undefined; onAccountChanged: (() => void) | undefined;
}) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [change, setChange] = useState<UserChange | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Feedback | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [denied, setDenied] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<AccountFilter>('all');
  const [created, setCreated] = useState(0);
  const active = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const directory = useRef<HTMLHeadingElement>(null);
  const newEmail = useRef<HTMLInputElement>(null);
  const canCreate = managementApi && hasCapability(actor, capabilities.create);
  const cursor = cursors.at(-1) ?? null;
  const load = useCallback((signal: AbortSignal) => api.listUsers(cursor, signal), [api, cursor, revision]);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, [managementApi]);
  useEffect(() => { if (change) dialog.current?.showModal(); }, [change]);
  useEffect(() => { if (message) feedback.current?.focus(); }, [message]);
  const locked = pending || blocked;
  function clearFilters(focusTarget: HTMLElement | null) {
    setQuery('');
    setFilter('all');
    focusTarget?.focus();
  }
  function requestChange(next: UserChange, name = '') { if (!locked) { setMessage(null); setDisplayName(name); setChange(next); } }
  function cancel() { if (!active.current) { dialog.current?.close(); setChange(null); } }
  async function confirm() {
    if (!change || !managementApi || active.current || locked) return;
    const controller = new AbortController(); active.current = controller; setPending(true);
    try {
      const result = await managementApi.apply(change, controller.signal);
      if (controller.signal.aborted) return;
      dialog.current?.close(); setChange(null);
      if (result.status === 'applied') {
        setMessage({ tone: 'success', text: change.kind === 'create'
          ? `Account created for ${change.email}. Find their account, create a password setup link and share it directly. No email has been sent.`
          : change.kind === 'change-role' ? `Account type for ${displayName} changed to ${roleLabels[change.role]}.`
            : `Account ${change.disabled ? 'deactivated' : 'reactivated'} for ${displayName}.` });
        if (change.kind === 'create') {
          setCreated(value => value + 1);
          setQuery(''); setFilter('all'); setCursors([null]);
        }
        setRevision(value => value + 1); onAccountChanged?.();
      } else {
        setMessage({ tone: result.status === 'conflict' ? 'warning' : 'error', text: managementMessages[result.status] });
        if (result.status === 'denied') { setBlocked(true); setDenied(true); onAccountChanged?.(); }
        if (result.status === 'conflict') setRevision(value => value + 1);
      }
    } catch {
      if (!controller.signal.aborted) {
        dialog.current?.close(); setChange(null); setBlocked(true);
        setMessage({ tone: 'error', text: 'The outcome is unknown. Do not repeat the request. Ask an administrator to check the account before continuing.' });
      }
    } finally { if (active.current === controller) { active.current = null; setPending(false); } }
  }
  if (denied) return <Notice tone="error">{managementMessages.denied}</Notice>;
  return <>
    {message && <div className="p3-management-result" tabIndex={-1} ref={feedback}>
      <Notice tone={message.tone}>{message.text}</Notice>
    </div>}
    <div className={`p3-admin-layout${canCreate ? '' : ' p3-admin-layout-list-only'}`}>
      <section className="p3-people-panel" aria-label="Account directory">
        <div className="p3-directory-heading">
          <h2 ref={directory} tabIndex={-1}>All accounts</h2>
          {canCreate && <button type="button" className="p3-primary-button p3-new-account" disabled={locked} onClick={() => newEmail.current?.focus()}>
            <Icon name="plus" size={18} />New account
          </button>}
        </div>
        <div className="p3-directory-filters">
          <label>Find on this page<input ref={search} type="search" aria-label="Find accounts on this page" value={query}
            onChange={event => setQuery(event.currentTarget.value)} placeholder="Email or account type" /></label>
          {managementApi && <label>Account status<select value={filter} onChange={event => setFilter(event.currentTarget.value as AccountFilter)}>
            <option value="all">All statuses</option><option value="active">Active</option>
            <option value="setup">Needs setup</option><option value="inactive">Inactive</option>
          </select></label>}
        </div>
        <ReadPanel key={cursor ?? 'first'} load={load}>{page => {
          const normalizedQuery = query.trim().toLowerCase();
          const filtered = Boolean(normalizedQuery) || filter !== 'all';
          const shown = page.items.filter(user => matchesStatus(user, filter) && `${accountLabel(user)} ${roleLabels[user.role]}`.toLowerCase().includes(normalizedQuery));
          const next = page.nextCursor;
          const repeated = next !== null && cursors.includes(next);
          return <>
            {filtered && <div className="p3-filter-summary">
              <span role="status">{shown.length} of {page.items.length} on this page</span>
              <button type="button" onClick={() => clearFilters(search.current)}>Clear filters</button>
            </div>}
            {shown.length ? <ul className="p3-user-list" aria-label="Users">{shown.map(user => <li className="p3-user-card" key={`${user.id}:${user.role}:${'disabled' in user ? user.disabled : 'unknown'}`}>
              <div className="p3-user-card-heading"><span className="p3-person-avatar" aria-hidden="true">{('email' in user && typeof user.email === 'string' ? user.email[0] : roleLabels[user.role][0])?.toUpperCase()}</span><div className="p3-user-card-identity"><h3>{accountLabel(user)}</h3><div className="p3-user-badges"><span className="p3-role-badge">{roleLabels[user.role]}</span>{user.id === actor.id && <span className="p3-you-badge">You</span>}{'disabled' in user && <span className={`p3-status-badge${user.disabled ? ' p3-status-inactive' : ''}`}>{user.disabled ? 'Inactive' : 'Active'}</span>}</div></div></div>
              <p className="p3-user-description">{roleDescriptions[user.role]}</p>
              {'credentialStatus' in user && (user.credentialStatus === 'ready' || user.credentialStatus === 'setup-required') && <p className={`p3-credential-status${user.credentialStatus === 'setup-required' ? ' p3-setup-needed' : ''}`}>{user.credentialStatus === 'ready' ? ('disabled' in user && user.disabled ? 'Password set' : 'Password set · ready to sign in') : 'Password not set · setup link needed'}</p>}
              {managementApi && 'disabled' in user && <UserActions target={user} actor={actor} capabilities={capabilities} disabled={locked} onChange={requestChange} />}
              {'disabled' in user && credentialActions && <fieldset className="p3-credential-controls" disabled={locked}>{credentialActions(user)}</fieldset>}
              <details className="p3-technical-details"><summary>Technical details</summary><p>Account ID</p><code>{user.id}</code></details>
            </li>)}</ul> : <Notice>
              {page.items.length || cursors.length > 1 ? 'No matching accounts on this page.' : canCreate ? 'No accounts yet. Create an account to get started.' : 'No accounts to display.'}
            </Notice>}
            {repeated && <Notice tone="warning">The next page could not be verified. No repeated request was sent.</Notice>}
            <nav className="p3-pagination" aria-label="Account pages">
              <button className="p3-secondary-button" disabled={locked || cursors.length === 1} onClick={() => { clearFilters(directory.current); setCursors(value => value.slice(0, -1)); }}>Previous users</button>
              <span>Page {cursors.length}</span>
              <button className="p3-secondary-button" disabled={locked || !next || repeated} onClick={() => {
                if (next && !repeated) { clearFilters(directory.current); setCursors(value => [...value, next]); }
              }}>Next users</button>
            </nav>
          </>;
        }}</ReadPanel>
      </section>
      {canCreate && <CreateUserForm key={created} emailRef={newEmail} disabled={locked} onChange={requestChange} />}
    </div>
    <dialog ref={dialog} aria-labelledby="p3-management-confirm" aria-describedby="p3-management-description" onCancel={event => { event.preventDefault(); cancel(); }}>
      <span className="p3-eyebrow">Review this change</span>
      <h2 id="p3-management-confirm">{change?.kind === 'create' ? 'Create this account?' : change?.kind === 'change-role'
        ? 'Change account type?' : change?.disabled ? 'Deactivate account?' : 'Reactivate account?'}</h2>
      <div id="p3-management-description">
        <p>{change && changeDescription(change, displayName)}</p>
        {change && change.kind !== 'create' && change.userId === actor.id && <Notice tone="warning" role="group">
          You’re changing your own access. The last active administrator cannot be removed.
        </Notice>}
      </div>
      <div className="p3-dialog-actions">
        <button className="p3-secondary-button" disabled={pending} autoFocus onClick={cancel}>Cancel</button>
        <button className="p3-primary-button" data-deactivate={change?.kind === 'set-disabled' && change.disabled}
          disabled={pending} onClick={() => { void confirm(); }}><span aria-live="polite">{pending ? 'Saving…' : 'Confirm change'}</span></button>
      </div>
    </dialog>
  </>;
}
