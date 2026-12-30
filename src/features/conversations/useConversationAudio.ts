import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { LearningLanguage } from '../../contracts';
import type { Line, Role } from '../../content/conversations/types';
import type { TutorVoice } from '../../foundation/live-model';
import { createReadAloud } from '../../platform/read-aloud';
import { useReadingPreferences, useStopReading } from '../../ui/ReadAloud';
import { copyFor } from '../../ui/course-copy';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { canRecord, dictate, dictationEngine, recordReply, type Capture } from '../situations/capture';

const cast: Record<Role, TutorVoice> = { Emma: 'willow', James: 'stone', Sophie: 'calandria', Alex: 'quartz' };

export function useConversationAudio(language: LearningLanguage, slow: boolean) {
  const t = copyFor(language);
  const preferences = useReadingPreferences();
  const [player] = useState(createReadAloud);
  const status = useSyncExternalStore(player.subscribe, () => player.status('scene'));
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  const [recording, setRecording] = useState<string>();
  const [interim, setInterim] = useState('');
  const [capture, setCapture] = useState<'pending' | 'dictating' | 'recording'>();
  const mic = useRef<Capture>(undefined);
  const audio = useRef<HTMLAudioElement>(null);
  const sounds = useInterfaceSounds();
  const stopReading = useStopReading();
  const generation = useRef(0);
  const engine = dictationEngine();
  const playing = status === 'loading' || status === 'playing';
  const remote = preferences.situation !== 'auto' || preferences.voice !== 'device';
  const enabled = preferences.speed !== 'off';

  function stop() {
    generation.current++;
    mic.current?.cancel();
    mic.current = undefined;
    player.stop();
    audio.current?.pause();
    setCapture(undefined); setInterim(''); setError('');
  }

  useLayoutEffect(() => {
    stopReading?.();
    const hide = () => { if (document.hidden) stop(); };
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', hide);
    return () => {
      generation.current++;
      mic.current?.cancel();
      mic.current = undefined;
      player.reset();
      audio.current?.pause();
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [player, stopReading]);
  useLayoutEffect(() => capture || playing ? sounds?.pause() : undefined, [capture, playing, sounds]);
  useLayoutEffect(() => () => { if (recording) URL.revokeObjectURL(recording); }, [recording]);

  function play(id: string, lines: Line[], deviceOnly = false) {
    stop();
    if (!enabled || (playing && id === source)) return;
    setSource(id);
    const attempt = generation.current;
    function next(i: number) {
      const line = lines[i];
      if (!line || attempt !== generation.current) return;
      const [role, text] = line;
      const voice = !remote || deviceOnly ? 'device' : preferences.situation === 'auto' ? cast[role] : preferences.situation;
      player.toggle('scene', text, language, slow ? 'slow' : preferences.speed, voice,
        { index: Object.keys(cast).indexOf(role), onEnd: () => next(i + 1) });
    }
    next(0);
  }

  function begin(options: { onText(text: string): void; remaining: number } | { onRecord(): void }) {
    stop();
    const attempt = generation.current;
    setCapture('pending');
    function done() {
      if (attempt !== generation.current) return false;
      generation.current++;
      mic.current = undefined;
      setCapture(undefined);
      setInterim('');
      return true;
    }
    const fail = (message: string) => { if (done()) setError(message); };
    try {
      if ('onText' in options && engine) {
        mic.current = dictate(engine, {
          ready: () => { if (attempt === generation.current) setCapture('dictating'); },
          interim: text => { if (attempt === generation.current) setInterim(text); },
          received: text => { if (done()) options.onText(text); },
          fail,
        }, language, options.remaining);
      } else if ('onRecord' in options && canRecord()) {
        mic.current = recordReply({
          ready: () => {
            if (attempt !== generation.current) return;
            setCapture('recording'); options.onRecord();
          },
          received: blob => { if (done()) setRecording(URL.createObjectURL(blob)); }, fail,
        }, language, undefined, 60);
      } else throw new Error('Unsupported capture');
    } catch { fail(t('Microphone unavailable.', 'Micro indisponible.', 'Microfone indisponível.')); }
  }

  const playbackError = status && !playing ? t(
    'Playback unavailable. Check your voice settings or read the text.',
    'Lecture indisponible. Vérifie tes réglages de voix ou lis le texte.',
    'Áudio indisponível. Confira as configurações de voz ou leia o texto.') : '';
  return { canDictate: !!engine, canRecord: canRecord(), begin, capture, interim, recording, audio,
    stop, stopReading: () => player.stop(), finish: () => mic.current?.stop(), play, playing: playing ? source : '', remote, enabled, error: error || playbackError };
}
export type ConversationAudio = ReturnType<typeof useConversationAudio>;
