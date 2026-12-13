import { Icon } from '../ui/Icon';
import { useInterfaceSounds } from '../ui/interface-sounds-context';
import { Notice } from '../ui/Notice';
import { LoadingStatus } from '../ui/LoadingStatus';
import { AppIconPicker } from '../ui/AppIconPicker';
import { SoundPreferences } from '../ui/SoundPreferences';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LearnerSettings } from '../contracts';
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
      {french ? 'Reintentar' : 'Try again'}
    </button>}>{french ? 'No se pudieron cargar los créditos.' : 'Credits could not be loaded.'}</Notice>;
  return <LoadingStatus>{french ? 'Cargando créditos…' : 'Loading credits…'}</LoadingStatus>;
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

const PERMISSION_LABELS_ES: Record<MicrophonePermission, string> = {
  granted: 'El acceso al micrófono está permitido.',
  denied: 'El acceso al micrófono está bloqueado. Habilitalo en la configuración del sitio en tu navegador y volvé a intentarlo.',
  prompt: 'El navegador te pedirá acceso al micrófono cuando inicies una llamada.',
  unknown: 'Tu navegador administra el permiso del micrófono.',
  unavailable: 'El micrófono no está disponible en este navegador.',
  missing: 'No encontramos un micrófono. Conectá uno y volvé a intentarlo.',
  busy: 'El micrófono está ocupado. Cerrá las otras apps que lo estén usando y volvé a intentarlo.',
  failed: 'No pudimos comprobar el micrófono. Volvé a intentarlo.',
};

const notices = new Map([
  ['Your preferences are waiting to sync.', 'Tus preferencias están pendientes de sincronización.'],
  ['Saving preferences…', 'Guardando preferencias…'],
  ['Preferences saved.', 'Preferencias guardadas.'],
  ['Preferences saved on this device.', 'Preferencias guardadas en este dispositivo.'],
  ['Preferences changed for this visit. Device storage is unavailable.', 'El almacenamiento no está disponible. Los cambios se aplican solo a esta visita.'],
  ['Preferences saved on this device. They will sync when you reconnect.', 'Preferencias guardadas en este dispositivo. Se sincronizarán cuando vuelvas a conectarte.'],
  ['Preferences changed for this visit. Reconnect to save them to your account.', 'Los cambios se aplican a esta visita. Volvé a conectarte para guardarlos en tu cuenta.'],
  ['Your account preferences could not be synced. Try again when you reconnect.', 'No se pudieron sincronizar tus preferencias. Volvé a intentarlo cuando te conectes.'],
]);

export function Preferences({ settings, onChange: applyChange, onClose, notice, profile, onSignOut, signingOut,
  resumeLearning, syncFailed, onRetrySync }: {
  resumeLearning: boolean; syncFailed: boolean; onRetrySync: () => Promise<void>;
  settings: LearnerSettings; onChange: (settings: LearnerSettings) => void;
  onClose: () => void; notice: string;
  profile?: ReactNode; onSignOut?: (() => void) | undefined; signingOut?: boolean;
}) {
  const french = settings.learningLanguage === 'fr';
  const localize = (en: string, es: string) => french ? es : en;
  const difficultyLabel = (dimension: 'grammar' | 'vocabulary') => dimension === 'grammar'
    ? localize('Grammar difficulty', 'Dificultad de gramática') : localize('Vocabulary difficulty', 'Dificultad de vocabulario');
  const dialog = useRef<HTMLDialogElement>(null);
  const [permission, setPermission] = useState<MicrophonePermission>('unknown');
  const [checking, setChecking] = useState(false);
  const [section, setSection] = useState(resumeLearning ? 'learning' : profile ? 'profile' : 'appearance');
  const [retrying, setRetrying] = useState(false);
  // A background refresh or a newly seeded account is not a user edit.
  const [edited, setEdited] = useState(resumeLearning);
  function onChange(next: LearnerSettings) {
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
    <div className="preferences-heading"><h2 id="preferences-title">{localize('Preferences', 'Preferencias')}</h2>
      <div className="preference-sync" role="status">
        {edited && !warning && notice && section !== 'profile' && <>
          <Icon name={saving ? 'pending' : 'check'} size={16} />
          <span className="sr-only">{localizedNotice}</span>
          <span aria-hidden="true">{saving ? localize('Saving…', 'Guardando…') : localize('Saved', 'Guardado')}</span>
        </>}
      </div>
      <button className="preferences-close" aria-label={localize('Close preferences', 'Cerrar preferencias')} onClick={onClose}>
        <Icon name="close" size={20} />
      </button></div>
    {warning && <Notice className="preference-warning" tone="warning" actions={syncFailed &&
      <button type="button" className="quiet-button" disabled={retrying} onClick={() => {
        setEdited(true); setRetrying(true);
        void onRetrySync().finally(() => setRetrying(false));
      }}>{retrying ? localize('Syncing…', 'Sincronizando…') : localize('Retry sync', 'Reintentar')}</button>}>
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
      <nav className="preferences-nav" aria-label={localize('Preferences sections', 'Secciones de preferencias')}>
        {([
          ['profile', localize('Profile', 'Perfil')],
          ['appearance', localize('Appearance', 'Apariencia')],
          ['sounds', localize('Sounds', 'Sonidos')],
          ['voice', localize('Voice', 'Voz')],
          ['learning', localize('Learning', 'Aprendizaje')],
        ] as const).filter(([id]) => id !== 'profile' || Boolean(profile || onSignOut)).map(([id, label]) =>
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined}
            aria-controls="preferences-content" title={label} onClick={() => showSection(id)}>
            <Icon name={id} size={27} />
            <span>{label}</span>
          </button>)}
      </nav>
      <div className="preferences-sidebar-footer">
        <button type="button" aria-current={section === 'credits' ? 'page' : undefined} aria-controls="preferences-content" title={localize('Credits', 'Créditos')}
          onClick={() => showSection('credits')}>
          <Icon name="credits" size={27} /><span>{localize('Credits', 'Créditos')}</span>
        </button>
      {onSignOut && <button type="button" disabled={signingOut} onClick={onSignOut} title={localize('Sign out', 'Cerrar sesión')}>
        <Icon name="signOut" size={27} />
        <span>{signingOut ? localize('Signing out…', 'Cerrando sesión…') : localize('Sign out', 'Cerrar sesión')}</span>
      </button>}
      </div>
      </div>
      <div id="preferences-content" className="preferences-content" ref={content}>
        {section === 'credits' && <Credits language={settings.learningLanguage} />}
        {section === 'profile' && <section className="preferences-section" aria-labelledby="profile-title">
          <h3 id="profile-title">{localize('Profile', 'Perfil')}</h3>
          {profile}
        </section>}
        {section === 'appearance' && <section className="preferences-section" aria-labelledby="appearance-title">
          <h3 id="appearance-title">{localize('Appearance', 'Apariencia')}</h3>
          <p className="muted">{localize('Choose a theme or follow your device settings.', 'Elegí un tema o usá la configuración del dispositivo.')}</p>
          <label className="setting-row theme-row"><span><i aria-hidden="true" className="theme-sample" data-theme-choice={settings.theme} />{localize('Theme', 'Tema')}</span><select aria-label={localize('Theme', 'Tema')} value={settings.theme} onChange={event => onChange({ ...settings, theme: event.target.value as LearnerSettings['theme'] })}>
            <option value="system">{localize('System', 'Sistema')}</option><option value="light">{localize('Light', 'Claro')}</option><option value="dark">{localize('Dark', 'Oscuro')}</option>
          </select></label>
          <AppIconPicker value={settings.appIcon} spanish={french} onChange={appIcon => onChange({ ...settings, appIcon })} />
        </section>}
        {section === 'sounds' && <SoundPreferences settings={settings} onChange={onChange} />}
        {section === 'voice' && <section className="preferences-section" aria-labelledby="microphone-title">
          <h3 id="microphone-title">{localize('Voice', 'Voz')}</h3>
          <p className="muted">{localize('Calls are optional. You can always practice by writing.', 'Las llamadas son opcionales. Siempre podés practicar por escrito.')}</p>
          <div className="microphone-panel" data-state={checking ? 'checking' : microphoneFailed ? 'warning' : permission}>
            <div className="microphone-symbol"><Icon name="voice" size={40} /></div>
            <div className="microphone-copy">
              <h4>{localize('Microphone', 'Micrófono')}</h4>
              <p role="status">{checking ? localize('Allow access in your browser if prompted.', 'Si el navegador te pide permiso, aceptalo para comprobar el acceso.')
                : (french ? PERMISSION_LABELS_ES : PERMISSION_LABELS)[permission]}</p>
            </div>
            {permission !== 'unavailable' && <button type="button" disabled={checking} onClick={() => void checkMicrophone()}>
              {checking ? localize('Checking microphone…', 'Comprobando micrófono…') : localize('Check microphone access', 'Comprobar acceso al micrófono')}</button>}
          </div>
          <p className="microphone-hint muted">{localize('This check releases the microphone immediately. It won’t start a call.', 'La prueba libera el micrófono de inmediato y no inicia una llamada.')}</p>
        </section>}
        {section === 'learning' && <section className="preferences-section" aria-labelledby="learning-title">
          <h3 id="learning-title">{localize('Learning', 'Aprendizaje')}</h3>
          <label className="setting-row" lang="es"><span>Idioma de aprendizaje</span><select aria-label="Idioma de aprendizaje" aria-describedby="language-note" value={settings.learningLanguage}
            onChange={event => onChange({ ...settings, learningLanguage: event.target.value as LearnerSettings['learningLanguage'], sentenceTense: 'all' })}>
            <option value="en">Inglés</option><option value="fr">Francés</option>
          </select></label>
          <p className="muted setting-note" id="language-note" lang="es">Cada idioma guarda tu progreso por separado.</p>
          <label className="setting-row"><span>{localize('Sentence tenses', 'Tiempos verbales')}</span><select aria-label={localize('Sentence tenses', 'Tiempos verbales')} aria-describedby="tense-note" value={settings.sentenceTense}
            onChange={event => onChange({ ...settings, sentenceTense: event.target.value as LearnerSettings['sentenceTense'] })}>
            <option value="all">{settings.learningLanguage === 'fr' ? 'Todos los tiempos franceses' : 'All English tenses'}</option>
            {getTenseGuide(settings.learningLanguage).map(item => <option key={item.tense} value={item.tense}>{item.label}</option>)}
          </select></label>
          <p className="muted setting-note" id="tense-note" lang={settings.learningLanguage === 'fr' ? 'es' : 'en'}>
            {settings.learningLanguage === 'fr' ? 'Se aplica a la próxima frase. Los verbos conservan sus tres formas.' : 'Applies to the next sentence. Verb lessons keep all three forms.'}
          </p>
          <h4 className="learning-group">{localize('Difficulty', 'Dificultad')}</h4>
          <div className="settings-grid">{(['grammar', 'vocabulary'] as const).map(dimension => <label key={dimension}>
            <span className="label-title">{difficultyLabel(dimension)}</span>
            <select aria-label={difficultyLabel(dimension)} value={settings.difficulty[dimension]} onChange={event => onChange({ ...settings, difficulty: { ...settings.difficulty, [dimension]: Number(event.target.value) as 1 | 2 | 3 } })}>
              <option value="1">{localize('1 · Start gently', '1 · Empezá de a poco')}</option><option value="2">{localize('2 · Build confidence', '2 · Ganá confianza')}</option><option value="3">{localize('3 · Add a challenge', '3 · Sumá un desafío')}</option>
            </select></label>)}</div>
          <h4 className="learning-group">{localize('Hints and corrections', 'Ayuda y correcciones')}</h4>
          <label className="check-label"><input type="checkbox" aria-describedby="help-note" checked={settings.helpEnabled} onChange={event => onChange({ ...settings, helpEnabled: event.target.checked })} />{localize('Offer help after written corrections', 'Ofrecer ayuda y revisar otras traducciones')}</label>
          <p className="muted setting-note" id="help-note">{localize(
            'When enabled, translations that do not match a local example are sent to the tutor for review. Otherwise they stay unchecked.',
            'Al activar la ayuda, las traducciones que no coinciden con un ejemplo local se envían al tutor para su revisión. Si la desactivás, quedan sin comprobar.',
          )}</p>
          <label className="check-label"><input type="checkbox" checked={settings.untimedHelp} onChange={event => onChange({ ...settings, untimedHelp: event.target.checked })} />{localize('Keep sound-help offers available until dismissed', 'Mantener la ayuda de pronunciación hasta que la cierres')}</label>
        </section>}
      </div>
    </div>
  </dialog>;
}
