import type { SituationLanguage } from '../../content/situation-choices';
import { useLayoutEffect, useRef, useState } from 'react';
import { createSituationPlayer } from './live-speech';
import { useSituationVoice } from '../../ui/ReadAloud';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { canRecord, dictate, dictationEngine, recordReply, type Capture } from './capture';

type Input = 'dictate' | 'record';
type Phase = 'writing' | 'choose' | 'waiting' | 'listening' | 'review';
type Sound = 'partner' | 'learner';

export function useRoleAudio(sessionId: string, language: SituationLanguage, paused: boolean, onTranscript: (text: string) => void) {
  const sounds = useInterfaceSounds();
  const voice = useSituationVoice();
  const pt = language === 'pt';
  const [partner] = useState(() => createSituationPlayer(language));
  const [preparing, setPreparing] = useState(false);
  const [phase, setPhase] = useState<Phase>('writing');
  const [method, setMethod] = useState<Input>();
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState<Sound>();
  const active = useRef<Capture | null>(null);
  const clip = useRef<string | null>(null);
  const live = useRef<AbortController | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const capturing = phase === 'waiting' || phase === 'listening';
  useLayoutEffect(() => capturing || playing ? sounds?.pause() : undefined, [capturing, playing, sounds]);

  function silence() {
    live.current?.abort();
    live.current = null;
    setPreparing(false);
    setPlaying(undefined);
    const current = player.current;
    player.current = null;
    if (!current) return;
    current.onended = current.onerror = null;
    current.pause();
    current.removeAttribute('src');
    current.load();
  }
  function release() {
    silence();
    active.current?.cancel();
    active.current = null;
    if (clip.current) URL.revokeObjectURL(clip.current);
    clip.current = null;
  }
  function reset() {
    release();
    setPhase('writing');
    setError('');
    setInterim('');
  }

  useLayoutEffect(() => {
    if (paused) reset();
    const hidden = () => { if (document.visibilityState === 'hidden') { partner.clear(); reset(); } };
    window.addEventListener('pagehide', reset);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', reset);
      partner.clear();
      release();
    };
  }, [paused, sessionId, voice, partner]);

  function replay() {
    if (active.current || paused) return;
    silence();
    if (!clip.current || playing === 'learner') return;
    setError('');
    const audio = new Audio(clip.current);
    player.current = audio;
    const failure = () => {
      if (player.current !== audio) return;
      silence();
      setError(pt ? 'Não foi possível reproduzir a gravação. Tente de novo em instantes.' : 'Impossible de lire cet enregistrement. Réessaie dans un instant.');
    };
    audio.onended = () => { if (player.current === audio) silence(); };
    audio.onerror = failure;
    setPlaying('learner');
    void audio.play().catch(failure);
  }
  function listen(line: string) {
    if (active.current || paused) return;
    silence();
    setError('');
    const controller = new AbortController();
    live.current = controller;
    setPlaying('partner');
    setPreparing(true);
    void partner.play(sessionId, line, voice, controller.signal, () => {
      if (live.current === controller) setPreparing(false);
    }).catch(() => {
      if (live.current === controller) setError(pt ? 'Voz ao vivo indisponível. Tente de novo ou continue por escrito.' : 'La voix en direct est indisponible. Réessaie ou continue par écrit.');
    }).finally(() => {
      if (live.current === controller) silence();
    });
  }

  function begin(input: Input) {
    if (paused || active.current) return;
    reset();
    setPhase('waiting');
    setMethod(input);
    const ready = () => setPhase('listening');
    function fail(message: string) {
      active.current = null;
      setPhase('choose');
      setError(message);
      setInterim('');
    }
    const engine = dictationEngine();
    try {
      if (input === 'dictate' && engine) {
        active.current = dictate(engine, { ready, fail, interim: setInterim, received(text) {
          active.current = null;
          setPhase('writing');
          setInterim('');
          onTranscript(text);
        } }, language);
      } else if (input === 'record' && canRecord()) {
        active.current = recordReply({ ready, fail, received(blob) {
          active.current = null;
          clip.current = URL.createObjectURL(blob);
          setPhase('review');
        } }, language);
      } else fail(pt ? 'Este modo de voz está indisponível no navegador.' : 'Ce mode vocal n’est pas disponible dans ce navigateur.');
    } catch { fail(pt ? 'O microfone não responde. Tente novamente ou responda por escrito.' : 'Le micro ne répond pas. Réessaie ou réponds par écrit.'); }
  }
  return {
    phase, method, capturing, playing, preparing, error, interim,
    hasDictation: Boolean(dictationEngine()), hasRecording: canRecord(),
    choose: () => { reset(); setPhase('choose'); },
    begin, stop: () => active.current?.stop(), reset,
    listen, silence, replay,
  };
}

export type RoleAudio = ReturnType<typeof useRoleAudio>;
