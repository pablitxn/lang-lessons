import { useLayoutEffect, useRef, useState } from 'react';
import { canRecord, recordReply, type Capture } from '../situations/capture';

type Track = 'model' | 'latest' | 'previous';
type Mode = Track | 'compare' | 'echo' | 'both';
type Phase = 'idle' | 'waiting' | 'recording' | 'finishing';
interface Take { url: string; blob: Blob }
interface Playback { mode: Mode; track: Track; turn: number; gap: boolean; progress: number }

/** Each prompt owns its playback chain, permission request and two most recent local takes. */
export function useOralAudio(model: string | undefined, heard?: () => void) {
  const playing = useRef<HTMLAudioElement | null>(null);
  const gap = useRef<number | undefined>(undefined);
  const capture = useRef<Capture | null>(null);
  const clips = useRef<Take[]>([]);
  const [takes, setTakes] = useState<Take[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [playback, setPlayback] = useState<Playback>();
  const [error, setError] = useState('');
  const [slow, setSlow] = useState(false);

  function silence() {
    window.clearTimeout(gap.current);
    const player = playing.current;
    playing.current = null;
    if (player) {
      player.onended = player.onerror = player.ontimeupdate = null;
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    setPlayback(undefined);
  }
  useLayoutEffect(() => silence, [model]);
  function cancel() {
    capture.current?.cancel();
    capture.current = null;
    setPhase('idle');
  }
  function clear() {
    silence();
    cancel();
    clips.current.forEach(clip => URL.revokeObjectURL(clip.url));
    clips.current = [];
    setTakes([]);
    setError('');
  }
  useLayoutEffect(() => {
    const hide = () => { if (document.hidden) clear(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', clear);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', clear);
      clear();
    };
  }, []);

  function play(mode: Mode, completed?: () => void) {
    if (capture.current || document.hidden) return;
    silence();
    setError('');
    if (playback?.mode === mode) return;
    const tracks: Track[] = mode === 'compare' ? ['model', 'latest'] : mode === 'both' ? ['previous', 'latest']
      : mode === 'echo' ? ['model', 'model', 'model'] : [mode];
    const player = new Audio();
    playing.current = player;
    const fail = () => {
      if (playing.current !== player) return;
      silence();
      setError('Não foi possível tocar o áudio. Tente de novo ou continue sem som.');
    };
    player.onerror = fail;
    function next(turn: number) {
      if (playing.current !== player) return;
      const track = tracks[turn]!;
      const src = track === 'model' ? model : takes[track === 'latest' ? 0 : 1]?.url;
      if (!src || document.hidden) return silence();
      const state = { mode, track, turn, gap: false, progress: 0 };
      setPlayback(state);
      player.src = src;
      player.playbackRate = track === 'model' && slow ? .75 : 1;
      player.ontimeupdate = () => {
        if (playing.current === player && Number.isFinite(player.duration) && player.duration > 0) {
          setPlayback({ ...state, progress: player.currentTime / player.duration });
        }
      };
      player.onended = () => {
        if (playing.current !== player) return;
        player.onended = player.ontimeupdate = null;
        if (track === 'model') heard?.();
        const last = turn + 1 === tracks.length;
        if (last && mode !== 'echo') {
          silence();
          completed?.();
          return;
        }
        setPlayback({ ...state, gap: true, progress: 1 });
        const delay = mode === 'echo' ? Math.max(1500, player.duration * 1000 / player.playbackRate + 400) : 360;
        gap.current = window.setTimeout(() => {
          if (playing.current !== player) return;
          if (last) silence();
          else next(turn + 1);
        }, delay);
      };
      void player.play().catch(fail);
    }
    next(0);
  }

  function record() {
    if (capture.current || document.hidden || !canRecord()) return;
    silence();
    setError('');
    setPhase('waiting');
    const fail = () => {
      capture.current = null;
      setPhase('idle');
      setError('Não foi possível gravar. Confira o microfone e a permissão ou pratique em voz alta sem gravar.');
    };
    try {
      // Some WebKit builds play their default fragmented MP4 but cannot decode it for pitch analysis.
      capture.current = recordReply({
        ready: () => setPhase('recording'), fail,
        received(blob) {
          capture.current = null;
          setPhase('idle');
          const clip = { url: URL.createObjectURL(blob), blob };
          clips.current.slice(1).forEach(item => URL.revokeObjectURL(item.url));
          clips.current = [clip, ...clips.current.slice(0, 1)];
          setTakes(clips.current);
        },
      }, 'pt', 'audio/webm;codecs=opus');
    } catch { fail(); }
  }
  function finish() {
    if (phase !== 'recording') return;
    setPhase('finishing');
    capture.current?.stop();
  }
  return {
    phase, playback, takes, error, slow, canRecord: canRecord(), play, record, finish, cancel, clear, silence,
    toggleSpeed() { silence(); setSlow(value => !value); },
  };
}
