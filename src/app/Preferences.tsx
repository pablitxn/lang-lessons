import { Icon } from '../ui/Icon';
import { useInterfaceSounds } from '../ui/interface-sounds-context';
import { Notice } from '../ui/Notice';
import { LoadingStatus } from '../ui/LoadingStatus';
import { AppIconPicker } from '../ui/AppIconPicker';
import { SoundPreferences } from '../ui/SoundPreferences';
import { VoicePreferences } from './VoicePreferences';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LearnerSettings } from '../contracts';
import type { AppSettings } from '../foundation/voice-preferences';
import { getTenseGuide } from '../content/tense-guide';
import './preferences.css';

function Credits({ language }: { language: LearnerSettings['learningLanguage'] }) {
  const [component, setComponent] = useState<typeof import('./LearningCredits').LearningCredits>();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void import('./LearningCredits').then(module => {
      if (active) setComponent(() => module.LearningCredits);
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);
  const french = language === 'fr';
  const Content = component;
  if (Content) return <Content language={language} />;
  if (failed) return <Notice tone="error" actions={
    <button type="button" className="quiet-button" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>
      {french ? 'Réessayer' : 'Try again'}
    </button>}>{french ? 'Impossible de charger les crédits.' : 'Credits could not be loaded.'}</Notice>;
  return <LoadingStatus>{french ? 'Chargement des crédits…' : 'Loading credits…'}</LoadingStatus>;
}

type MicrophonePermission = PermissionState | 'unknown' | 'unavailable' | 'missing' | 'busy' | 'failed';
const PERMISSION_LABELS: Record<MicrophonePermission, string> = {
  granted: 'Microphone access is allowed.',
  denied: 'Microphone access is blocked. Allow it in your browser’s site settings, then try again.',
  prompt: 'Your browser will ask for microphone access when you start a call.',
  unknown: 'Microphone permission is managed by your browser.',
  unavailable: 'Microphone access is unavailable in this browser.',
  missing: 'No microphone found. Connect one and try again.',
  busy: 'Your microphone is busy. Close other apps using it and try again.',
  failed: 'The microphone check didn’t finish. Try again.',
};

const PERMISSION_LABELS_FR: Record<MicrophonePermission, string> = {
  granted: 'L’accès au micro est autorisé.',
  denied: 'L’accès au micro est bloqué. Autorise-le dans les paramètres du site de ton navigateur, puis réessaie.',
  prompt: 'Ton navigateur te demandera l’accès au micro au début de l’appel.',
  unknown: 'Ton navigateur gère l’accès au micro.',
  unavailable: 'Ce navigateur ne permet pas d’accéder au micro.',
  missing: 'Aucun micro détecté. Branche un micro et réessaie.',
  busy: 'Le micro est occupé. Ferme les autres applications qui l’utilisent et réessaie.',
  failed: 'Le test du micro a échoué. Réessaie.',
};

const notices = new Map([
  ['Your preferences are waiting to sync.', 'Tes préférences sont en attente de synchronisation.'],
  ['Saving preferences…', 'Enregistrement des préférences…'],
  ['Preferences saved.', 'Préférences enregistrées.'],
  ['Preferences saved on this device.', 'Préférences enregistrées sur cet appareil.'],
  ['Preferences changed for this visit. Device storage is unavailable.', 'Le stockage est indisponible. Tes modifications ne s’appliquent qu’à cette session.'],
  ['Preferences saved on this device. They will sync when you reconnect.', 'Tes préférences sont enregistrées sur cet appareil. Elles seront synchronisées dès que tu seras de nouveau en ligne.'],
  ['Preferences changed for this visit. Reconnect to save them to your account.', 'Tes modifications s’appliquent à cette session. Reconnecte-toi pour les enregistrer dans ton compte.'],
  ['Your account preferences could not be synced. Try again when you reconnect.', 'Impossible de synchroniser tes préférences. Réessaie quand tu seras de nouveau en ligne.'],
]);

export function Preferences({ settings, onChange: applyChange, onClose, notice, profile, onSignOut, signingOut,
  resumeLearning, syncFailed, onRetrySync }: {
  resumeLearning: boolean; syncFailed: boolean; onRetrySync: () => Promise<void>;
  settings: AppSettings; onChange: (settings: AppSettings) => void;
  onClose: () => void; notice: string;
  profile?: ReactNode; onSignOut?: (() => void) | undefined; signingOut?: boolean;
}) {
  const french = settings.learningLanguage === 'fr';
  const localize = (en: string, fr: string) => french ? fr : en;
  const languageLabel = french ? 'Langue d’apprentissage' : 'Idioma de aprendizaje';
  const difficultyLabel = (dimension: 'grammar' | 'vocabulary') => dimension === 'grammar'
    ? localize('Grammar difficulty', 'Niveau de grammaire') : localize('Vocabulary difficulty', 'Niveau de vocabulaire');
  const dialog = useRef<HTMLDialogElement>(null);
  const [permission, setPermission] = useState<MicrophonePermission>('unknown');
  const [checking, setChecking] = useState(false);
  const [section, setSection] = useState(resumeLearning ? 'learning' : profile ? 'profile' : 'appearance');
  const [retrying, setRetrying] = useState(false);
  // A background refresh or a newly seeded account is not a user edit.
  const [edited, setEdited] = useState(resumeLearning);
  function onChange(next: AppSettings) {
    setEdited(true);
    applyChange(next);
  }
  const localizedNotice = french ? notices.get(notice) ?? notice : notice;
  const deviceOnly = notice === 'Preferences changed for this visit. Device storage is unavailable.';
  const warning = syncFailed || deviceOnly;
  const saving = notice === 'Saving preferences…' || notice === 'Your preferences are waiting to sync.';
  const microphoneFailed = ['denied', 'unavailable', 'missing', 'busy', 'failed'].includes(permission);
  const permissionRevision = useRef(0);
  const content = useRef<HTMLDivElement>(null);
  const sounds = useInterfaceSounds();
  function showSection(next: string) {
    if (next !== section) void sounds?.play('select');
    setSection(next);
    content.current?.scrollTo(0, 0);
  }
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    const element = dialog.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    let permissionStatus: PermissionStatus | undefined;
    let cancelled = false;
    const initialRevision = permissionRevision.current;
    const update = () => { if (!cancelled && permissionStatus) setPermission(permissionStatus.state); };
    if (!navigator.mediaDevices?.getUserMedia) setPermission('unavailable');
    else if (navigator.permissions?.query) {
      void navigator.permissions.query({ name: 'microphone' as PermissionName }).then(status => {
        if (cancelled) return;
        permissionStatus = status;
        if (permissionRevision.current === initialRevision) update();
        status.addEventListener('change', update);
      }).catch(() => {});
    }
    return () => {
      active.current = false;
      cancelled = true;
      permissionStatus?.removeEventListener('change', update);
      element?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  async function checkMicrophone() {
    if (checking || !navigator.mediaDevices?.getUserMedia) return;
    permissionRevision.current++;
    setChecking(true);
    const resumeSounds = sounds?.pause();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Permission checks release the device immediately and never start a call.
      stream.getTracks().forEach(track => track.stop());
      if (active.current) setPermission('granted');
    } catch (error) {
      if (!active.current) return;
      const name = error instanceof DOMException ? error.name : '';
      setPermission(name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'missing'
        : name === 'NotReadableError' ? 'busy' : 'failed');
    } finally {
      resumeSounds?.();
      if (active.current) setChecking(false);
    }
  }

  return <dialog ref={dialog} className="preferences-dialog" aria-labelledby="preferences-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="preferences-heading"><h2 id="preferences-title">{localize('Preferences', 'Préférences')}</h2>
      <div className="preference-sync" role="status">
        {edited && !warning && notice && section !== 'profile' && <>
          <Icon name={saving ? 'pending' : 'check'} size={16} />
          <span className="sr-only">{localizedNotice}</span>
          <span aria-hidden="true">{saving ? localize('Saving…', 'Enregistrement…') : localize('Saved', 'Enregistré')}</span>
        </>}
      </div>
      <button className="preferences-close" aria-label={localize('Close preferences', 'Fermer les préférences')} onClick={onClose}>
        <Icon name="close" size={20} />
      </button></div>
    {warning && <Notice className="preference-warning" tone="warning" actions={syncFailed &&
      <button type="button" className="quiet-button" disabled={retrying} onClick={() => {
        setEdited(true); setRetrying(true);
        void onRetrySync().finally(() => setRetrying(false));
      }}>{retrying ? localize('Syncing…', 'Synchronisation…') : localize('Retry sync', 'Réessayer')}</button>}>
      {localizedNotice}
    </Notice>}
    <div className="preferences-layout">
      <div className="preferences-sidebar" onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const choices = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[aria-controls]')];
        const current = choices.findIndex(choice => choice === event.target);
        if (current < 0) return;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1
          : event.key === 'ArrowDown' ? (current + 1) % choices.length
          : event.key === 'ArrowUp' ? (current + choices.length - 1) % choices.length : -1;
        if (next < 0) return;
        event.preventDefault();
        choices[next]?.focus();
      }}>
      <nav className="preferences-nav" aria-label={localize('Preferences sections', 'Rubriques des préférences')}>
        {([
          ['profile', localize('Profile', 'Profil')],
          ['appearance', localize('Appearance', 'Apparence')],
          ['sounds', localize('Sounds', 'Sons')],
          ['voice', localize('Voice', 'Voix')],
          ['learning', localize('Learning', 'Apprentissage')],
        ] as const).filter(([id]) => id !== 'profile' || Boolean(profile || onSignOut)).map(([id, label]) =>
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined}
            aria-controls="preferences-content" title={label} onClick={() => showSection(id)}>
            <Icon name={id} size={27} />
            <span>{label}</span>
          </button>)}
      </nav>
      <div className="preferences-sidebar-footer">
        <button type="button" aria-current={section === 'credits' ? 'page' : undefined} aria-controls="preferences-content" title={localize('Credits', 'Crédits')}
          onClick={() => showSection('credits')}>
          <Icon name="credits" size={27} /><span>{localize('Credits', 'Crédits')}</span>
        </button>
      {onSignOut && <button type="button" disabled={signingOut} onClick={onSignOut} title={localize('Sign out', 'Se déconnecter')}>
        <Icon name="signOut" size={27} />
        <span>{signingOut ? localize('Signing out…', 'Déconnexion…') : localize('Sign out', 'Se déconnecter')}</span>
      </button>}
      </div>
      </div>
      <div id="preferences-content" className="preferences-content" ref={content}>
        {section === 'credits' && <Credits language={settings.learningLanguage} />}
        {section === 'profile' && <section className="preferences-section" aria-labelledby="profile-title">
          <h3 id="profile-title">{localize('Profile', 'Profil')}</h3>
          {profile}
        </section>}
        {section === 'appearance' && <section className="preferences-section" aria-labelledby="appearance-title">
          <h3 id="appearance-title">{localize('Appearance', 'Apparence')}</h3>
          <p className="muted">{localize('Choose a theme or follow your device settings.', 'Choisis un thème ou utilise celui de ton appareil.')}</p>
          <label className="setting-row theme-row"><span><i aria-hidden="true" className="theme-sample" data-theme-choice={settings.theme} />{localize('Theme', 'Thème')}</span><select aria-label={localize('Theme', 'Thème')} value={settings.theme} onChange={event => onChange({ ...settings, theme: event.target.value as LearnerSettings['theme'] })}>
            <option value="system">{localize('System', 'Système')}</option><option value="light">{localize('Light', 'Clair')}</option><option value="dark">{localize('Dark', 'Sombre')}</option>
          </select></label>
          <AppIconPicker value={settings.appIcon} french={french} onChange={appIcon => onChange({ ...settings, appIcon })} />
        </section>}
        {section === 'sounds' && <SoundPreferences settings={settings} onChange={onChange} />}
        {section === 'voice' && <section className="preferences-section" aria-labelledby="microphone-title">
          <h3 id="microphone-title">{localize('Voice', 'Voix')}</h3>
          <VoicePreferences settings={settings} onChange={onChange} />
          <div className="microphone-panel" data-state={checking ? 'checking' : microphoneFailed ? 'warning' : permission}>
            <div className="microphone-symbol"><Icon name="voice" size={40} /></div>
            <div className="microphone-copy">
              <h4>{localize('Microphone', 'Micro')}</h4>
              <p role="status">{checking ? localize('Allow access in your browser if prompted.', 'Si ton navigateur te le demande, autorise l’accès au micro.')
                : (french ? PERMISSION_LABELS_FR : PERMISSION_LABELS)[permission]}</p>
            </div>
            {permission !== 'unavailable' && <button type="button" disabled={checking} onClick={() => void checkMicrophone()}>
              {checking ? localize('Checking microphone…', 'Test du micro…') : localize('Check microphone access', 'Vérifier l’accès au micro')}</button>}
          </div>
          <p className="microphone-hint muted">{localize('This check releases the microphone immediately. It won’t start a call.', 'Le micro se désactive aussitôt après le test. Aucun appel n’est lancé.')}</p>
        </section>}
        {section === 'learning' && <section className="preferences-section" aria-labelledby="learning-title">
          <h3 id="learning-title">{localize('Learning', 'Apprentissage')}</h3>
          <label className="setting-row" lang={french ? 'fr' : 'es'}><span>{languageLabel}</span><select aria-label={languageLabel} aria-describedby="language-note" value={settings.learningLanguage}
            onChange={event => onChange({ ...settings, learningLanguage: event.target.value as LearnerSettings['learningLanguage'], sentenceTense: 'all' })}>
            <option value="en">{french ? 'Anglais' : 'Inglés'}</option><option value="fr">{french ? 'Français' : 'Francés'}</option>
          </select></label>
          <p className="muted setting-note" id="language-note" lang={french ? 'fr' : 'es'}>
            {french ? 'Ta progression est enregistrée séparément pour chaque langue.' : 'Cada idioma guarda tu progreso por separado.'}
          </p>
          <label className="setting-row"><span>{localize('Sentence tenses', 'Temps verbaux')}</span><select aria-label={localize('Sentence tenses', 'Temps verbaux')} aria-describedby="tense-note" value={settings.sentenceTense}
            onChange={event => onChange({ ...settings, sentenceTense: event.target.value as LearnerSettings['sentenceTense'] })}>
            <option value="all">{localize('All English tenses', 'Tous les temps')}</option>
            {getTenseGuide(settings.learningLanguage).map(item => <option key={item.tense} value={item.tense}>{item.label}</option>)}
          </select></label>
          <p className="muted setting-note" id="tense-note" lang={settings.learningLanguage}>
            {localize('Applies to the next sentence. Verb lessons keep all three forms.', 'Ce choix s’applique à la prochaine phrase. Les exercices de verbes gardent les trois formes.')}
          </p>
          <h4 className="learning-group">{localize('Difficulty', 'Difficulté')}</h4>
          <div className="settings-grid">{(['grammar', 'vocabulary'] as const).map(dimension => <label key={dimension}>
            <span className="label-title">{difficultyLabel(dimension)}</span>
            <select aria-label={difficultyLabel(dimension)} value={settings.difficulty[dimension]} onChange={event => onChange({ ...settings, difficulty: { ...settings.difficulty, [dimension]: Number(event.target.value) as 1 | 2 | 3 } })}>
              <option value="1">{localize('1 · Start gently', '1 · Débutant')}</option><option value="2">{localize('2 · Build confidence', '2 · Intermédiaire')}</option><option value="3">{localize('3 · Add a challenge', '3 · Avancé')}</option>
            </select></label>)}</div>
          <h4 className="learning-group">{localize('Hints and corrections', 'Aide et corrections')}</h4>
          <label className="check-label"><input type="checkbox" aria-describedby="help-note" checked={settings.helpEnabled} onChange={event => onChange({ ...settings, helpEnabled: event.target.checked })} />{localize('Offer help after written corrections', 'Proposer de l’aide et vérifier les autres traductions')}</label>
          <p className="muted setting-note" id="help-note">{localize(
            'When enabled, translations that do not match a local example are sent to the tutor for review. Otherwise they stay unchecked.',
            'Si tu actives cette option, les traductions que l’application ne reconnaît pas sont envoyées au tuteur IA. Tu peux aussi travailler sans vérification automatique et demander de l’aide pour un seul essai.',
          )}</p>
          <label className="check-label"><input type="checkbox" checked={settings.untimedHelp} onChange={event => onChange({ ...settings, untimedHelp: event.target.checked })} />{localize('Keep sound-help offers available until dismissed', 'Garder l’aide à la prononciation visible jusqu’à ce que tu la fermes')}</label>
        </section>}
      </div>
    </div>
  </dialog>;
}
