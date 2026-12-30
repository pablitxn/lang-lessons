import { useEffect, useState } from 'react';
import { RoleIcon } from '../situations/RoleControls';
import { inspectSound, type measureSignal } from './signal';
import { useOralAudio } from './use-oral-audio';

type Signal = ReturnType<typeof measureSignal>;
type Audio = ReturnType<typeof useOralAudio>;

export function useSignal(source: string | Blob | undefined) {
  const [result, setResult] = useState<{ source: string | Blob; signal: Signal }>();
  useEffect(() => {
    if (!source || typeof OfflineAudioContext === 'undefined') { setResult(undefined); return; }
    const controller = new AbortController();
    void inspectSound(source, controller.signal).then(signal => {
      if (signal && !controller.signal.aborted) setResult({ source, signal });
    }).catch(() => { /* The browser may play a recording it cannot decode for visualization. */ });
    return () => controller.abort();
  }, [source]);
  return result?.source === source ? result?.signal : undefined;
}

function Waveform({ signal, progress }: { signal: Signal | undefined; progress: number }) {
  if (!signal) return <span className="oral-track" aria-hidden="true"><i style={{ width: progress * 100 + '%' }} /></span>;
  return <svg className="oral-wave" viewBox="0 0 256 46" preserveAspectRatio="none" aria-hidden="true">
    {signal.bars.map((bar, i) => <rect key={i} x={i * 4} y={22 - bar * 21} width="2.6" height={2 + bar * 42}
      rx="1.3" opacity={i < signal.bars.length * progress ? 1 : .48} />)}
  </svg>;
}

function Melody({ name, signal }: { name: string; signal: Signal }) {
  const points = signal.contour;
  let move = true;
  const path = points.map((pitch, index) => {
    if (pitch === null || Math.abs(pitch) > 10) { move = true; return ''; }
    const segment = (move ? 'M' : 'L') + (index * 320 / (points.length - 1)).toFixed(1) + ' ' + (24 - pitch * 2.2).toFixed(1);
    move = false;
    return segment;
  }).join(' ');
  return <div><span>{name}</span>
    <svg viewBox="0 0 320 48" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 24H320" stroke="currentColor" opacity=".22" strokeDasharray="3 4" />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </div>;
}

const time = (seconds: number) => seconds.toFixed(1).replace('.', ',') + ' s';

function PlayTrack({ label, playing, disabled, play, signal, progress }: {
  label: string; playing: boolean; disabled: boolean; play(): void; signal?: Signal | undefined; progress: number;
}) {
  return <button className="oral-play" type="button" disabled={disabled} onClick={play}>
    <span className="oral-play-icon">
      {playing ? <RoleIcon name="stop" /> : <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M7 4.9a1.6 1.6 0 0 1 2.4-1.4l11 7.1a1.7 1.7 0 0 1 0 2.8l-11 7.1A1.6 1.6 0 0 1 7 19.1Z" />
      </svg>}
    </span>
    <span className="oral-track-label">
      {playing ? 'Parar' : label}
      {signal && <span aria-hidden="true">{time(signal.duration)}</span>}
    </span>
    <Waveform signal={signal} progress={progress} />
  </button>;
}

export function PitchComparison({ first, second, names }: {
  first?: Signal | undefined; second?: Signal | undefined; names: [string, string];
}) {
  if (!first?.contour.length || !second?.contour.length) return null;
  return <details className="oral-pitch">
    <summary>Comparar entonação</summary>
    <Melody name={names[0]} signal={first} />
    <Melody name={names[1]} signal={second} />
    <p lang="es">Mirá dónde sube y baja cada voz en su propio registro. Las curvas son aproximadas. Los huecos indican que no se pudo estimar el tono.</p>
  </details>;
}

export function RecordingActions({ audio }: { audio: Audio }) {
  return <>
    {audio.phase === 'recording' && <button className="oral-action oral-stop" type="button" onClick={audio.finish}><RoleIcon name="stop" />Parar gravação</button>}
    <button type="button" className="oral-text" onClick={audio.cancel}>Cancelar</button>
  </>;
}

export function StudioNote({ audio }: { audio: Audio }) {
  const { phase, playback } = audio;
  return <p className="oral-note" role="status">
    {phase === 'waiting' ? 'Aguardando permissão do microfone…' : phase === 'recording' ? 'Gravando… até 30 segundos.'
      : phase === 'finishing' ? 'Preparando sua gravação…'
      : playback?.mode === 'echo' ? `${playback.gap ? 'Sua vez! Repita' : 'Modelo'} · ${playback.turn + 1} de 3`
      : playback?.mode === 'compare' ? (playback.track === 'model' ? 'Primeiro, o modelo…' : 'Agora, sua voz…')
      : playback?.mode === 'both' ? (playback.track === 'previous' ? 'Ouvindo o tom A…' : 'Ouvindo o tom B…')
      : !audio.canRecord ? 'Gravação indisponível neste navegador. Repita em voz alta.'
      : 'As gravações ficam só aqui e somem ao mudar de trecho, sair ou ocultar a página.'}
  </p>;
}

export function AudioStudio({ src, listenOnly = false, onHeard }: {
  src?: string | undefined; listenOnly?: boolean; onHeard?: () => void;
}) {
  const audio = useOralAudio(src, onHeard);
  const { phase, playback, takes, slow, play } = audio;
  const reference = useSignal(src);
  const mine = useSignal(takes[0]?.blob);
  const recording = phase !== 'idle';
  const echo = playback?.mode === 'echo';
  const comparing = playback?.mode === 'compare';
  const playing = playback?.mode === 'model';
  const muted = mine && mine.seconds < .12;
  return <div className="oral-studio">
    {src && <div className="oral-model">
      <PlayTrack label={listenOnly ? 'Ouvir' : 'Modelo'} playing={playing} disabled={recording} play={() => play('model')}
        signal={reference} progress={playback?.track === 'model' ? playback.progress : 0} />
      <button type="button" className="oral-speed" aria-pressed={slow} disabled={recording} onClick={audio.toggleSpeed}
        aria-label={slow ? 'Voltar à velocidade normal' : 'Ouvir mais devagar'}>{slow ? '0,75×' : '1×'}</button>
    </div>}
    {!listenOnly && <>
      {takes.length > 0 && <div className="oral-mine">
        <PlayTrack label="Minha voz" playing={playback?.mode === 'latest'} disabled={recording} play={() => play('latest')}
          signal={mine} progress={playback?.track === 'latest' ? playback.progress : 0} />
        <button type="button" className="oral-text" disabled={recording} onClick={audio.clear}>Apagar</button>
      </div>}
      {mine && <p className="oral-measure" lang="es" role="status">{muted
        ? 'Casi no se detecta sonido. Acercate al micrófono y probá de nuevo.'
        : <>Tiempo de voz aprox.{reference ? ` · Modelo ${time(reference.seconds)}` : ''} · Tu voz {time(mine.seconds)}</>}</p>}
      <PitchComparison first={reference} second={mine} names={['Modelo', 'Minha voz']} />
      <div className="oral-controls">
        {recording ? <RecordingActions audio={audio} /> : <>
          {audio.canRecord && <button className="oral-action" type="button" onClick={audio.record}>
            <RoleIcon name="mic" />{takes.length ? 'Gravar de novo' : 'Gravar minha voz'}
          </button>}
          {src && takes.length > 0 && <button className="oral-action" type="button" onClick={() => play('compare')}>{comparing ? 'Parar comparação' : 'Comparar'}</button>}
          {takes.length > 1 && <button className="oral-action" type="button" onClick={() => play('previous')}>{playback?.mode === 'previous' ? 'Parar anterior' : 'Ouvir anterior'}</button>}
          {src && <button className="oral-action" type="button" onClick={() => play('echo')}>{echo ? 'Parar eco' : 'Eco ×3'}</button>}
        </>}
      </div>
      <StudioNote audio={audio} />
    </>}
    {audio.error && <p className="oral-error" role="alert">{audio.error}</p>}
  </div>;
}
