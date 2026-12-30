import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { RoleIcon } from '../situations/RoleControls';
import type { Activity, Copy, Episode, Line } from '../../content/conversations/types';
import type { ConversationAudio } from './useConversationAudio';

const Photos = lazy(() => import('./Photos').then(module => ({ default: module.Photos })));

export function Speaker({ line, t, audio, id, local = false }: {
  line: Line; t: Copy; audio: ConversationAudio; id: string; local?: boolean;
}) {
  const active = audio.playing === id;
  const action = active ? t('Stop', 'Arrêter', 'Parar') : t('Listen', 'Écouter', 'Ouvir');
  return <div className="cc-speaker" data-person={line[0]}>
    <div><strong>{line[0]}</strong><p>{line[1]}</p></div>
    {audio.enabled && <button type="button" className="cc-audio" disabled={!!audio.capture}
      onClick={() => audio.play(id, [line], local)} aria-label={action + ' · ' + line[0]} aria-pressed={active}>
      <RoleIcon name={active ? 'stop' : 'listen'} />
    </button>}
  </div>;
}

function Tape({ lines, t, audio }: { lines: Line[]; t: Copy; audio: ConversationAudio }) {
  const active = audio.playing === 'tape';
  return <div className="cc-tape">
    {audio.enabled && <button type="button" className="cc-action" disabled={!!audio.capture}
      onClick={() => audio.play('tape', lines)} aria-pressed={active}>
      <RoleIcon name={active ? 'stop' : 'listen'} />
      {active ? t('Stop', 'Arrêter', 'Parar') : t('Play dialogue', 'Écouter le dialogue', 'Ouvir diálogo')}
    </button>}
    <details open={!audio.enabled}>
      <summary>{t('Transcript', 'Transcription', 'Transcrição')}</summary>
      {lines.map(([role, text], i) => <p key={i}><strong>{role}</strong> · {text}</p>)}
    </details>
  </div>;
}

function Minute({ t, audio }: { t: Copy; audio: ConversationAudio }) {
  const [seconds, setSeconds] = useState(60);
  const [deadline, setDeadline] = useState<number>();
  const recorded = useRef(false);
  const recording = audio.capture === 'recording';
  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) setDeadline(undefined);
    };
    if (recorded.current && !recording) {
      // The encoder can finish before the last interval tick.
      if (deadline - performance.now() < 50) setSeconds(0);
      else tick();
      setDeadline(undefined);
      return;
    }
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [deadline, recording]);
  const start = () => { setSeconds(60); setDeadline(performance.now() + 60_000); };
  return <div className="cc-minute">
    <strong role="timer">{seconds === 60 ? '1:00' : '0:' + String(seconds).padStart(2, '0')}</strong>
    {!audio.capture && <button type="button" className="cc-action"
      onClick={() => { recorded.current = false; if (deadline) setDeadline(undefined); else { audio.stop(); start(); } }}>
      {deadline ? t('Stop timer', 'Arrêter le chrono', 'Parar cronômetro') : t('Start timer', 'Lancer le chrono', 'Iniciar cronômetro')}
    </button>}
    {audio.canRecord && !audio.capture && !deadline &&
      <button className="cc-action" type="button" onClick={() => audio.begin({ onRecord: () => { recorded.current = true; start(); } })}>
        <RoleIcon name="mic" />{t('Record locally', 'Enregistrer ici', 'Gravar aqui')}
      </button>}
    {audio.recording && !audio.capture && <audio ref={audio.audio} controls src={audio.recording} onPlay={audio.stopReading} />}
    {!seconds && <span role="status">{t('Time’s up!', 'Temps écoulé !', 'Tempo esgotado!')}</span>}
  </div>;
}

export function ActivityExtras({ activity, scene, step, audio, t }: {
  activity: Activity; scene: Episode; step: number; audio: ConversationAudio; t: Copy;
}) {
  return <>
    {scene.photos && <Suspense fallback={null}><Photos key={step} photos={scene.photos} step={step} t={t} /></Suspense>}
    {scene.word && <div className="cc-words"><strong>{scene.word.word}</strong>
      {scene.word.forbidden.map(word => <s key={word}>{word}</s>)}
    </div>}
    {activity === 'minute' && <Minute t={t} audio={audio} />}
    {activity === 'listen' && scene.opening && <Tape lines={scene.opening} t={t} audio={audio} />}
  </>;
}

export function CaptureControls({ t, audio, onText, direct, remaining }: {
  t: Copy; audio: ConversationAudio; onText(text: string): void; direct: boolean; remaining: number;
}) {
  if (audio.capture) return <div className="cc-capture">
    <span role="status">{audio.capture === 'pending' ? t('Starting…', 'Ouverture…', 'Iniciando…')
      : audio.interim || (audio.capture === 'dictating' ? t('Listening…', 'Je t’écoute…', 'Ouvindo…') : t('Recording…', 'Enregistrement…', 'Gravando…'))}</span>
    {audio.capture !== 'pending' && <button type="button" className="cc-action" onClick={audio.finish}>
      {t('Stop', 'Arrêter', 'Parar')}
    </button>}
    <button type="button" className="cc-link" onClick={audio.stop}>{t('Cancel', 'Annuler', 'Cancelar')}</button>
  </div>;
  if (!audio.canDictate) return null;
  return <button type="button" className="cc-action" disabled={remaining < 1} onClick={() => audio.begin({ onText, remaining })}>
    <RoleIcon name="mic" />{direct ? t('Speak & send', 'Parler et envoyer', 'Falar e enviar') : t('Dictate', 'Dicter', 'Ditar')}
  </button>;
}
