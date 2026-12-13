import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CUSTOM_SOUND_PACKS, LIBRARY_SOUND_PACKS, type LearnerSettings, type SoundPack } from '../contracts';
import { soundAllowed, type SoundCue } from '../platform/interface-sounds';
import { Icon } from './Icon';
import { useInterfaceSounds } from './interface-sounds-context';
import './sound-preferences.css';

const names: Record<SoundPack, [string, string]> = {
  bubble: ['Bubbles', 'Burbujas'], paper: ['Paper', 'Papel'], pebble: ['Pebbles', 'Piedritas'],
  puff: ['Clouds', 'Nubes'], spring: ['Spring', 'Resorte'], click: ['Click', 'Clic'],
  switch: ['Switch', 'Botón'], snap: ['Glass', 'Cristal'], slide: ['Breeze', 'Brisa'], pixel: ['Pixel', 'Píxel'],
};
const previews: Record<SoundCue, [string, string]> = {
  navigate: ['Next', 'Avanzar'], back: ['Back', 'Volver'], select: ['Selection', 'Elegir'],
  success: ['Success', 'Confirmación'], notification: ['Notification', 'Aviso'],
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
  const es = settings.learningLanguage === 'fr';
  const text = (english: string, spanish: string) => es ? spanish : english;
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
      {field === 'soundEnabled' ? (settings[field] ? text('On', 'Sí') : text('Off', 'No')) : label}
    </label>;
  }
  function category(field: 'navigationSounds' | 'notificationSounds', label: string, cues: SoundCue[]) {
    return <div className="sound-category">
      {toggle(field, label)}
      <div className="sound-previews">
        {cues.map(cue => {
          const name = text(...previews[cue]);
          return <button key={cue} type="button" disabled={paused || !soundAllowed(settings, cue)}
            aria-label={text('Play ', 'Probar ') + name.toLowerCase()} onClick={() => preview(cue)}>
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
      <h3 id={id}>{text('Sounds', 'Sonidos')}</h3>
      {toggle('soundEnabled', text('Sound effects', 'Efectos de sonido'))}
    </div>
    <p className="muted">{paused ? text('Sounds are paused during calls and microphone checks.', 'Los sonidos se pausan en llamadas y pruebas de micrófono.')
      : !settings.soundEnabled ? text('Turn on sound effects to try the sets below.', 'Activá los efectos para probar las colecciones.')
      : settings.soundVolume === 0 ? text('Turn up the volume to try a sound.', 'Subí el volumen para probar un sonido.')
      : !settings.navigationSounds && !settings.notificationSounds ? text('Turn on navigation or notifications to try a sound.', 'Activá navegación o notificaciones para probar un sonido.')
      : text('Pick a set to hear it. Sounds pause during calls.', 'Elegí una colección para escucharla. Los sonidos se pausan en las llamadas.')}</p>
    <Volume label={text('Volume', 'Volumen')} value={settings.soundVolume}
      onChange={soundVolume => change({ ...settings, soundVolume })} />
    <div className="sound-collections" role="radiogroup" aria-label={text('Sound set', 'Colección de sonidos')}>
      {[CUSTOM_SOUND_PACKS, LIBRARY_SOUND_PACKS].map((packs, index) => <div key={index}>
        <h4>{index ? 'Kenney' : text('Originals', 'Originales')}</h4>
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
    {category('navigationSounds', text('Navigation', 'Navegación'), ['navigate', 'back', 'select'])}
    {category('notificationSounds', text('Notifications', 'Notificaciones'), ['success', 'notification'])}
    {failed && <p className="muted" role="status">{text('Couldn’t play this sound. Try again.', 'No se pudo reproducir el sonido. Volvé a intentarlo.')}</p>}
  </section>;
}
