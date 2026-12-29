import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { copyFor } from './course-copy';
import { CUSTOM_SOUND_PACKS, LIBRARY_SOUND_PACKS, type LearnerSettings, type SoundPack } from '../contracts';
import { soundAllowed, type SoundCue } from '../platform/interface-sounds';
import { Icon } from './Icon';
import { useInterfaceSounds } from './interface-sounds-context';
import './sound-preferences.css';

const names: Record<SoundPack, [string, string, string]> = {
  bubble: ['Bubbles', 'Bulles', 'Bolhas'], paper: ['Paper', 'Papier', 'Papel'], pebble: ['Pebbles', 'Galets', 'Pedrinhas'],
  puff: ['Clouds', 'Nuages', 'Nuvens'], spring: ['Spring', 'Ressort', 'Mola'], click: ['Click', 'Clic', 'Clique'],
  switch: ['Switch', 'Bouton', 'Interruptor'], snap: ['Glass', 'Cristal', 'Vidro'], slide: ['Breeze', 'Brise', 'Brisa'], pixel: ['Pixel', 'Pixel', 'Pixel'],
};
const previews: Record<SoundCue, [string, string, string]> = {
  navigate: ['Next', 'Suivant', 'Avançar'], back: ['Back', 'Retour', 'Voltar'], select: ['Selection', 'Sélection', 'Seleção'],
  success: ['Success', 'Succès', 'Sucesso'], notification: ['Notification', 'Notification', 'Notificação'],
};
const idleSubscribe = () => () => {};
const idle = () => false;

function Volume({ value, label, onChange }: { value: number; label: string; onChange(value: number): void }) {
  // Keep dragging local so one gesture produces one account update.
  const dragging = useRef(false);
  const [draft, setDraft] = useState<number>();
  function commit() {
    dragging.current = false;
    if (draft !== undefined && draft !== value) onChange(draft);
    setDraft(undefined);
  }
  return <label className="sound-volume">
    {label}
    <input type="range" aria-label={label} min="0" max="100" value={draft ?? value}
      aria-valuetext={`${draft ?? value}%`} onPointerDown={() => { dragging.current = true; }}
      onChange={event => {
        const volume = event.currentTarget.valueAsNumber;
        if (dragging.current) setDraft(volume);
        else onChange(volume);
      }}
      onPointerUp={commit} onPointerCancel={commit} onBlur={commit} />
    <span>{draft ?? value}%</span>
  </label>;
}

export function SoundPreferences({ settings, onChange }: {
  settings: LearnerSettings; onChange(next: LearnerSettings): void;
}) {
  const sounds = useInterfaceSounds();
  const id = useId();
  const [failed, setFailed] = useState(false);
  const text = copyFor(settings.learningLanguage);
  const paused = useSyncExternalStore(sounds?.subscribe ?? idleSubscribe, sounds?.isPaused ?? idle);
  useLayoutEffect(() => sounds?.stopPreview, [sounds]);
  function preview(cue: SoundCue, next = settings) {
    setFailed(false);
    void sounds?.play(cue, next).then(played => { if (played === false) setFailed(true); });
  }
  function change(next: LearnerSettings) {
    onChange(next);
    if (next.soundEnabled && (!settings.soundEnabled || settings.soundPack !== next.soundPack)) {
      preview(next.navigationSounds ? 'navigate' : 'notification', next);
    } else setFailed(false);
  }
  function toggle(field: 'soundEnabled' | 'navigationSounds' | 'notificationSounds', label: string) {
    return <label className="check-label">
      <input type="checkbox" role="switch" aria-label={label} checked={settings[field]}
        onChange={event => change({ ...settings, [field]: event.target.checked })} />
      {field === 'soundEnabled' ? (settings[field] ? text('On', 'Activés', 'Ativado') : text('Off', 'Désactivés', 'Desativado')) : label}
    </label>;
  }
  function category(field: 'navigationSounds' | 'notificationSounds', label: string, cues: SoundCue[]) {
    return <div className="sound-category">
      {toggle(field, label)}
      <div className="sound-previews">
        {cues.map(cue => {
          const name = text(...previews[cue]);
          return <button key={cue} type="button" disabled={paused || !soundAllowed(settings, cue)}
            aria-label={text('Play ' + name.toLowerCase(), `Écouter le son « ${name} »`, `Ouvir o som “${name}”`)} onClick={() => preview(cue)}>
            <svg aria-hidden="true" width="11" height="12" viewBox="0 0 11 12" fill="currentColor">
              <path d="M1 2Q1 0 3 1L10 5Q11.5 6 10 7L3 11Q1 12 1 10Z" />
            </svg>{name}
          </button>;
        })}
      </div>
    </div>;
  }
  return <section className="preferences-section sound-settings" aria-labelledby={id}>
    <div className="sound-heading">
      <h3 id={id}>{text('Sounds', 'Sons', 'Sons')}</h3>
      {toggle('soundEnabled', text('Sound effects', 'Effets sonores', 'Efeitos sonoros'))}
    </div>
    <p className="muted">{paused ? text('Sounds are paused during calls and microphone checks.', 'Les sons sont coupés pendant les appels et les tests du micro.', 'Os sons ficam pausados durante chamadas e testes de microfone.')
      : !settings.soundEnabled ? text('Turn on sound effects to try the sets below.', 'Active les effets sonores pour écouter les collections.', 'Ative os efeitos sonoros para experimentar as opções abaixo.')
      : settings.soundVolume === 0 ? text('Turn up the volume to try a sound.', 'Augmente le volume pour écouter un son.', 'Aumente o volume para ouvir um som.')
      : !settings.navigationSounds && !settings.notificationSounds ? text('Turn on navigation or notifications to try a sound.', 'Active les sons de navigation ou de notification pour les écouter.', 'Ative a navegação ou as notificações para ouvir um som.')
      : text('Pick a set to hear it. Sounds pause during calls.', 'Choisis une collection pour l’écouter. Les sons sont coupés pendant les appels.', 'Escolha um conjunto para ouvir. Os sons são pausados durante chamadas.')}</p>
    <Volume label="Volume" value={settings.soundVolume}
      onChange={soundVolume => change({ ...settings, soundVolume })} />
    <div className="sound-collections" role="radiogroup" aria-label={text('Sound set', 'Collection de sons', 'Conjunto de sons')}>
      {[CUSTOM_SOUND_PACKS, LIBRARY_SOUND_PACKS].map((packs, index) => <div key={index}>
        <h4>{index ? 'Kenney' : text('Originals', 'Créations originales', 'Originais')}</h4>
        <div className="sound-choices">
          {packs.map(pack => <label key={pack}>
            <input type="radio" name={id} value={pack} checked={settings.soundPack === pack}
              onChange={() => change({ ...settings, soundPack: pack })} />
            <Icon name={pack} size={34} />
            <span>{text(...names[pack])}</span>
            {settings.soundPack === pack && <span className="sound-tick"><Icon name="check" size={12} /></span>}
          </label>)}
        </div>
      </div>)}
    </div>
    {category('navigationSounds', text('Navigation', 'Navigation', 'Navegação'), ['navigate', 'back', 'select'])}
    {category('notificationSounds', text('Notifications', 'Notifications', 'Notificações'), ['success', 'notification'])}
    {failed && <p className="muted" role="status">{text('Couldn’t play this sound. Try again.', 'Impossible de lire ce son. Réessaie.', 'Não foi possível tocar este som. Tente novamente.')}</p>}
  </section>;
}
