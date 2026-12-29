import { useEffect, useRef, useState, type ReactNode } from 'react';
import { copyFor } from '../ui/course-copy';
import { Icon } from '../ui/Icon';
import { useInterfaceSounds } from '../ui/interface-sounds-context';
import { Notice } from '../ui/Notice';
import { LoadingStatus } from '../ui/LoadingStatus';
import { AppIconPicker } from '../ui/AppIconPicker';
import { SoundPreferences } from '../ui/SoundPreferences';
import { VoicePreferences } from './VoicePreferences';
import { languageTags, type LearnerSettings } from '../contracts';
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
  const pt = language === 'pt';
  const Content = component;
  if (Content) return <Content language={language} />;
  if (failed) return <Notice tone="error" actions={
    <button type="button" className="quiet-button" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>
      {pt ? 'Tentar novamente' : french ? 'Réessayer' : 'Try again'}
    </button>}>{pt ? 'Não foi possível abrir os créditos.' : french ? 'Impossible de charger les crédits.' : 'Credits could not be loaded.'}</Notice>;
  return <LoadingStatus>{pt ? 'Carregando créditos…' : french ? 'Chargement des crédits…' : 'Loading credits…'}</LoadingStatus>;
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

const PERMISSION_LABELS_PT: Record<MicrophonePermission, string> = {
  granted: 'O acesso ao microfone está permitido.',
  denied: 'Acesso bloqueado. Permita o microfone nas configurações do site e tente novamente.',
  prompt: 'O navegador vai pedir acesso ao microfone quando você iniciar uma chamada.',
  unknown: 'Seu navegador controla o acesso ao microfone.',
  unavailable: 'Este navegador não permite acessar o microfone.',
  missing: 'Nenhum microfone encontrado. Conecte um e tente novamente.',
  busy: 'O microfone está ocupado. Feche os outros aplicativos que o usam e tente novamente.',
  failed: 'O teste do microfone não foi concluído. Tente novamente.',
};

const notices = new Map<string, [string, string]>([
  ['Your preferences are waiting to sync.', ['Tes préférences sont en attente de synchronisation.', 'Suas preferências aguardam sincronização.']],
  ['Saving preferences…', ['Enregistrement des préférences…', 'Salvando preferências…']],
  ['Preferences saved.', ['Préférences enregistrées.', 'Preferências salvas.']],
  ['Preferences saved on this device.', ['Préférences enregistrées sur cet appareil.', 'Preferências salvas neste dispositivo.']],
  ['Preferences changed for this visit. Device storage is unavailable.', ['Le stockage est indisponible. Tes modifications ne s’appliquent qu’à cette session.', 'Armazenamento indisponível. As alterações só valem nesta sessão.']],
  ['Preferences saved on this device. They will sync when you reconnect.', ['Tes préférences sont enregistrées sur cet appareil. Elles seront synchronisées dès que tu seras de nouveau en ligne.', 'Preferências salvas neste dispositivo. A sincronização será feita quando a conexão voltar.']],
  ['Preferences changed for this visit. Reconnect to save them to your account.', ['Tes modifications s’appliquent à cette session. Reconnecte-toi pour les enregistrer dans ton compte.', 'As alterações só valem nesta sessão. Reconecte para salvá-las na conta.']],
  ['Your account preferences could not be synced. Try again when you reconnect.', ['Impossible de synchroniser tes préférences. Réessaie quand tu seras de nouveau en ligne.', 'Não foi possível sincronizar as preferências. Tente novamente ao se reconectar.']],
]);

export function Preferences({ settings, onChange: applyChange, onClose, notice, profile, onSignOut, signingOut,
  resumeLearning, syncFailed, onRetrySync }: {
  resumeLearning: boolean; syncFailed: boolean; onRetrySync: () => Promise<void>;
  settings: AppSettings; onChange: (settings: AppSettings) => void;
  onClose: () => void; notice: string;
  profile?: ReactNode; onSignOut?: (() => void) | undefined; signingOut?: boolean;
}) {
  const french = settings.learningLanguage === 'fr';
  const pt = settings.learningLanguage === 'pt';
  const localize = copyFor(settings.learningLanguage);
  const languageLabel = pt ? 'Idioma de estudo' : french ? 'Langue d’apprentissage' : 'Idioma de aprendizaje';
  const difficultyLabel = (dimension: 'grammar' | 'vocabulary') => dimension === 'grammar'
    ? localize('Grammar difficulty', 'Niveau de grammaire', 'Nível de gramática') : localize('Vocabulary difficulty', 'Niveau de vocabulaire', 'Nível de vocabulário');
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
  const localizedNotice = notices.has(notice) ? localize(notice, ...notices.get(notice)!) : notice;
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
    <div className="preferences-heading"><h2 id="preferences-title">{localize('Preferences', 'Préférences', 'Preferências')}</h2>
      <div className="preference-sync" role="status">
        {edited && !warning && notice && section !== 'profile' && <>
          <Icon name={saving ? 'pending' : 'check'} size={16} />
          <span className="sr-only">{localizedNotice}</span>
          <span aria-hidden="true">{saving ? localize('Saving…', 'Enregistrement…', 'Salvando…') : localize('Saved', 'Enregistré', 'Salvo')}</span>
        </>}
      </div>
      <button className="preferences-close" aria-label={localize('Close preferences', 'Fermer les préférences', 'Fechar preferências')} onClick={onClose}>
        <Icon name="close" size={20} />
      </button></div>
    {warning && <Notice className="preference-warning" tone="warning" actions={syncFailed &&
      <button type="button" className="quiet-button" disabled={retrying} onClick={() => {
        setEdited(true); setRetrying(true);
        void onRetrySync().finally(() => setRetrying(false));
      }}>{retrying ? localize('Syncing…', 'Synchronisation…', 'Sincronizando…') : localize('Retry sync', 'Réessayer', 'Tentar sincronizar')}</button>}>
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
      <nav className="preferences-nav" aria-label={localize('Preferences sections', 'Rubriques des préférences', 'Seções das preferências')}>
        {([
          ['profile', localize('Profile', 'Profil', 'Perfil')],
          ['appearance', localize('Appearance', 'Apparence', 'Aparência')],
          ['sounds', localize('Sounds', 'Sons', 'Sons')],
          ['voice', localize('Voice', 'Voix', 'Voz')],
          ['learning', localize('Learning', 'Apprentissage', 'Aprendizado')],
        ] as const).filter(([id]) => id !== 'profile' || Boolean(profile || onSignOut)).map(([id, label]) =>
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined}
            aria-controls="preferences-content" title={label} onClick={() => showSection(id)}>
            <Icon name={id} size={27} />
            <span>{label}</span>
          </button>)}
      </nav>
      <div className="preferences-sidebar-footer">
        <button type="button" aria-current={section === 'credits' ? 'page' : undefined} aria-controls="preferences-content" title={localize('Credits', 'Crédits', 'Créditos')}
          onClick={() => showSection('credits')}>
          <Icon name="credits" size={27} /><span>{localize('Credits', 'Crédits', 'Créditos')}</span>
        </button>
      {onSignOut && <button type="button" disabled={signingOut} onClick={onSignOut} title={localize('Sign out', 'Se déconnecter', 'Sair da conta')}>
        <Icon name="signOut" size={27} />
        <span>{signingOut ? localize('Signing out…', 'Déconnexion…', 'Saindo…') : localize('Sign out', 'Se déconnecter', 'Sair da conta')}</span>
      </button>}
      </div>
      </div>
      <div id="preferences-content" className="preferences-content" ref={content}>
        {section === 'credits' && <Credits language={settings.learningLanguage} />}
        {section === 'profile' && <section className="preferences-section" aria-labelledby="profile-title">
          <h3 id="profile-title">{localize('Profile', 'Profil', 'Perfil')}</h3>
          {profile}
        </section>}
        {section === 'appearance' && <section className="preferences-section" aria-labelledby="appearance-title">
          <h3 id="appearance-title">{localize('Appearance', 'Apparence', 'Aparência')}</h3>
          <p className="muted">{localize('Choose a theme or follow your device settings.', 'Choisis un thème ou utilise celui de ton appareil.', 'Escolha um tema ou siga o padrão do seu dispositivo.')}</p>
          <label className="setting-row theme-row"><span><i aria-hidden="true" className="theme-sample" data-theme-choice={settings.theme} />{localize('Theme', 'Thème', 'Tema')}</span><select aria-label={localize('Theme', 'Thème', 'Tema')} value={settings.theme} onChange={event => onChange({ ...settings, theme: event.target.value as LearnerSettings['theme'] })}>
            <option value="system">{localize('System', 'Système', 'Sistema')}</option><option value="light">{localize('Light', 'Clair', 'Claro')}</option><option value="dark">{localize('Dark', 'Sombre', 'Escuro')}</option>
          </select></label>
          <AppIconPicker value={settings.appIcon} language={settings.learningLanguage} onChange={appIcon => onChange({ ...settings, appIcon })} />
        </section>}
        {section === 'sounds' && <SoundPreferences settings={settings} onChange={onChange} />}
        {section === 'voice' && <section className="preferences-section" aria-labelledby="microphone-title">
          <h3 id="microphone-title">{localize('Voice', 'Voix', 'Voz')}</h3>
          <VoicePreferences settings={settings} onChange={onChange} />
          <div className="microphone-panel" data-state={checking ? 'checking' : microphoneFailed ? 'warning' : permission}>
            <div className="microphone-symbol"><Icon name="voice" size={40} /></div>
            <div className="microphone-copy">
              <h4>{localize('Microphone', 'Micro', 'Microfone')}</h4>
              <p role="status">{checking ? localize('Allow access in your browser if prompted.', 'Si ton navigateur te le demande, autorise l’accès au micro.', 'Se o navegador pedir permissão, permita o acesso.')
                : (pt ? PERMISSION_LABELS_PT : french ? PERMISSION_LABELS_FR : PERMISSION_LABELS)[permission]}</p>
            </div>
            {permission !== 'unavailable' && <button type="button" disabled={checking} onClick={() => void checkMicrophone()}>
              {checking ? localize('Checking microphone…', 'Test du micro…', 'Verificando microfone…') : localize('Check microphone access', 'Vérifier l’accès au micro', 'Verificar acesso ao microfone')}</button>}
          </div>
          <p className="microphone-hint muted">{localize('This check releases the microphone immediately. It won’t start a call.', 'Le micro se désactive aussitôt après le test. Aucun appel n’est lancé.', 'O teste libera o microfone imediatamente e não inicia uma chamada.')}</p>
        </section>}
        {section === 'learning' && <section className="preferences-section" aria-labelledby="learning-title">
          <h3 id="learning-title">{localize('Learning', 'Apprentissage', 'Aprendizado')}</h3>
          <label className="setting-row" lang={pt ? 'pt-BR' : french ? 'fr' : 'es'}><span>{languageLabel}</span><select aria-label={languageLabel} aria-describedby="language-note" value={settings.learningLanguage}
            onChange={event => onChange({ ...settings, learningLanguage: event.target.value as LearnerSettings['learningLanguage'], sentenceTense: 'all' })}>
            <option value="en">{pt ? 'Inglês' : french ? 'Anglais' : 'Inglés'}</option><option value="fr">{localize('Francés', 'Français', 'Francês')}</option>
            <option value="pt">{localize('Portugués (Brasil)', 'Portugais (Brésil)', 'Português (Brasil)')}</option>
          </select></label>
          <p className="muted setting-note" id="language-note" lang={pt ? 'pt-BR' : french ? 'fr' : 'es'}>
            {pt ? 'Seu progresso é salvo separadamente para cada idioma.' : french ? 'Ta progression est enregistrée séparément pour chaque langue.' : 'Cada idioma guarda tu progreso por separado.'}
          </p>
          <label className="setting-row"><span>{localize('Sentence tenses', 'Temps verbaux', 'Tempos e modos verbais')}</span><select aria-label={localize('Sentence tenses', 'Temps verbaux', 'Tempos e modos verbais')} aria-describedby="tense-note" value={settings.sentenceTense}
            onChange={event => onChange({ ...settings, sentenceTense: event.target.value as LearnerSettings['sentenceTense'] })}>
            <option value="all">{localize('All English tenses', 'Tous les temps', 'Todos os tempos e modos')}</option>
            {getTenseGuide(settings.learningLanguage).map(item => <option key={item.tense} value={item.tense}>{item.label}</option>)}
          </select></label>
          <p className="muted setting-note" id="tense-note" lang={languageTags[settings.learningLanguage]}>
            {localize('Applies to the next sentence. Verb lessons keep all three forms.', 'Ce choix s’applique à la prochaine phrase. Les exercices de verbes gardent les trois formes.', 'Vale para a próxima frase. As lições de verbos mantêm as três formas.')}
          </p>
          <h4 className="learning-group">{localize('Difficulty', 'Difficulté', 'Dificuldade')}</h4>
          <div className="settings-grid">{(['grammar', 'vocabulary'] as const).map(dimension => <label key={dimension}>
            <span className="label-title">{difficultyLabel(dimension)}</span>
            <select aria-label={difficultyLabel(dimension)} value={settings.difficulty[dimension]} onChange={event => onChange({ ...settings, difficulty: { ...settings.difficulty, [dimension]: Number(event.target.value) as 1 | 2 | 3 } })}>
              <option value="1">{localize('1 · Start gently', '1 · Débutant', '1 · Iniciante')}</option><option value="2">{localize('2 · Build confidence', '2 · Intermédiaire', '2 · Intermediário')}</option><option value="3">{localize('3 · Add a challenge', '3 · Avancé', '3 · Avançado')}</option>
            </select></label>)}</div>
          <h4 className="learning-group">{localize('Hints and corrections', 'Aide et corrections', 'Dicas e correções')}</h4>
          <label className="check-label"><input type="checkbox" aria-describedby="help-note" checked={settings.helpEnabled} onChange={event => onChange({ ...settings, helpEnabled: event.target.checked })} />{localize('Offer help after written corrections', 'Proposer de l’aide et vérifier les autres traductions', 'Oferecer ajuda e verificar outras traduções')}</label>
          <p className="muted setting-note" id="help-note">{localize(
            'When enabled, translations that do not match a local example are sent to the tutor for review. Otherwise they stay unchecked.',
            'Si tu actives cette option, les traductions que l’application ne reconnaît pas sont envoyées au tuteur IA. Tu peux aussi travailler sans vérification automatique et demander de l’aide pour un seul essai.', 'Quando esta opção está ativa, as traduções que não coincidem com os exemplos locais são enviadas ao tutor de IA. Você também pode desativá-la e pedir ajuda para uma única tentativa.')}</p>
          <label className="check-label"><input type="checkbox" checked={settings.untimedHelp} onChange={event => onChange({ ...settings, untimedHelp: event.target.checked })} />{localize('Keep sound-help offers available until dismissed', 'Garder l’aide à la prononciation visible jusqu’à ce que tu la fermes', 'Manter a ajuda de pronúncia visível até eu fechar')}</label>
        </section>}
      </div>
    </div>
  </dialog>;
}
