import { createContext, useContext, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { languageTags, type LearningLanguage } from '../contracts';
import { copyFor } from './course-copy';
import type { ReadingVoice, SituationVoice } from '../foundation/voice-preferences';
import { voiceSamples } from '../foundation/reading-lines';
import { createReadAloud, type ReadingLanguage, type ReadingSpeed } from '../platform/read-aloud';
import { useInterfaceSounds } from './interface-sounds-context';

const idle = () => false;
const noop = () => () => {};
const languageNames = {
  en: { en: 'English', fr: 'French', es: 'Spanish', pt: 'Brazilian Portuguese' },
  fr: { en: 'anglais', fr: 'français', es: 'espagnol', pt: 'portugais du Brésil' },
  pt: { en: 'inglês', fr: 'francês', es: 'espanhol', pt: 'português do Brasil' },
};
const Reading = createContext<{
  player: ReturnType<typeof createReadAloud>;
  speed: ReadingSpeed;
  voice: ReadingVoice;
  situation: SituationVoice;
  language: LearningLanguage;
  paused: boolean;
} | null>(null);

/** Reading uses the existing microphone and session holds, independently of navigation effects. */
export function ReadAloudProvider({ children, language, preferencesOpen, voice, situation, speed }: {
  children: ReactNode; language: LearningLanguage; preferencesOpen: boolean;
  voice: ReadingVoice; situation: SituationVoice; speed: ReadingSpeed;
}) {
  const [player] = useState(createReadAloud);
  const sounds = useInterfaceSounds();
  const paused = useSyncExternalStore(sounds?.subscribe ?? noop, sounds?.isPaused ?? idle, idle);
  const value = useMemo(() => ({ player, speed, voice, situation, paused, language }), [player, speed, voice, situation, paused, language]);
  useLayoutEffect(() => { player.reset(); }, [player, paused, preferencesOpen, language, speed, voice, situation]);
  useLayoutEffect(() => {
    const hide = () => { if (document.hidden) player.reset(); };
    const leave = () => player.reset();
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hide);
    return () => {
      leave();
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [player]);
  return <Reading.Provider value={value}>{children}</Reading.Provider>;
}

export function useStopReading() { return useContext(Reading)?.player.stop; }

export function useReadingPreferences() {
  const reading = useContext(Reading);
  return { speed: reading?.speed ?? 'normal', voice: reading?.voice ?? 'device', situation: reading?.situation ?? 'auto' };
}

export function useSituationVoice(): SituationVoice { return useContext(Reading)?.situation ?? 'auto'; }

/** Personal writing and external dictionary entries stay with the device's speech engine. */
export function DeviceReading({ children }: { children: ReactNode }) {
  const reading = useContext(Reading);
  if (!reading || reading.voice === 'device') return children;
  return <Reading.Provider value={{ ...reading, voice: 'device' }}>{children}</Reading.Provider>;
}

export function VoicePreview({ voice, language, label, speed = 'normal' }: {
  voice: ReadingVoice; language: LearningLanguage; label: string; speed?: ReadingSpeed;
}) {
  const reading = useContext(Reading);
  if (!reading) return null;
  return <ReadingControl reading={{ ...reading, voice, speed: speed === 'slow' ? 'slow' : 'normal' }}
    text={voiceSamples[language]} language={language} preview={label} />;
}

function ReadingNotice({ language, children }: { language: LearningLanguage; children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { ref.current?.showPopover?.(); }, []);
  return <span className="reading-notice" lang={languageTags[language]} ref={ref} popover="manual" role="status">{children}</span>;
}

interface ReadingProps { text: string; language: ReadingLanguage; localOnly?: boolean }
export function ListenButton({ text, language, localOnly = false }: ReadingProps) {
  const reading = useContext(Reading);
  if (!reading || reading.speed === 'off' || !text.trim()) return null;
  return <ReadingControl reading={localOnly ? { ...reading, voice: 'device' } : reading} text={text} language={language} />;
}

export function SpokenText({ text, language, children, localOnly = false }: ReadingProps & { children?: ReactNode }) {
  return <span className="spoken-text"><span>{children ?? text}</span><ListenButton text={text} language={language} localOnly={localOnly} /></span>;
}

function ReadingControl({ text, language, reading, preview }: {
  preview?: string;
  text: string; language: ReadingLanguage; reading: NonNullable<React.ContextType<typeof Reading>>;
}) {
  const { player, speed, voice, paused } = reading;
  const owner = useId();
  const control = useRef<HTMLButtonElement>(null);
  const status = useSyncExternalStore(player.subscribe, () => player.status(owner), () => undefined);
  const active = status === 'loading' || status === 'playing';
  useLayoutEffect(() => () => player.stop(owner), [player, owner, text, language, speed, voice]);
  useLayoutEffect(() => {
    const details = control.current?.closest('details');
    if (!status || !details) return;
    const close = () => { if (!details.open) player.stop(owner); };
    details.addEventListener('toggle', close);
    return () => details.removeEventListener('toggle', close);
  }, [player, owner, status]);
  const label = copyFor(reading.language);
  const action = paused ? label('Reading paused during calls and recording', 'Lecture suspendue pendant les appels et les enregistrements', 'Leitura pausada durante chamadas e gravações')
    : active ? label('Stop reading', 'Arrêter la lecture', 'Parar leitura') : label('Listen', 'Écouter', 'Ouvir');
  const excerpt = text.length > 80 ? text.slice(0, 77) + '…' : text;
  const name = preview && !paused && !active ? preview : reading.language === 'pt' ? `${action} “${excerpt}”` : reading.language === 'fr' ? `${action} « ${excerpt} »` : `${action}${!paused && !active ? ' to' : ''} “${excerpt}”`;
  const voiceLanguage = languageNames[reading.language][language];
  const error = status === 'unsupported'
    ? label('This browser doesn’t support reading aloud.', 'Ce navigateur ne prend pas en charge la lecture à voix haute.', 'Este navegador não permite a leitura em voz alta.')
    : status === 'no-voice'
    ? label(`Install a local voice for ${voiceLanguage} on your device and try again.`,
        `Installe une voix en ${voiceLanguage} sur ton appareil, puis réessaie.`,
        `Instale uma voz em ${voiceLanguage} no dispositivo e tente novamente.`)
    : status === 'failed' && voice !== 'device'
    ? label('OpenAI voice unavailable. Try again or choose your device voice in preferences.', 'Voix OpenAI indisponible. Réessaie ou choisis la voix de ton appareil dans les préférences.', 'Voz da OpenAI indisponível. Tente novamente ou selecione a voz do seu dispositivo nas preferências.')
    : status === 'failed' ? label('Couldn’t play this audio. Try again.', 'Lecture impossible. Réessaie.', 'Não foi possível reproduzir o áudio. Tente novamente.') : '';
  return <>
    <button ref={control} className="listen-button" type="button" lang={languageTags[reading.language]} data-skip-written-check
      disabled={paused} title={preview && !paused && !active ? preview : action} aria-busy={status === 'loading'} aria-label={name} data-reading={status}
      onPointerDown={event => {
        // Keep an unfinished draft focused, including in browsers that blur without focusing buttons.
        if (document.activeElement?.matches('input, textarea')) event.preventDefault();
      }}
      onClick={() => { if (!paused && !document.hidden) player.toggle(owner, text, language, speed, voice); }}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
        {active ? <rect x="5" y="5" width="14" height="14" rx="3" /> : <>
          <path d="M3 8h4l5-4q1-.8 1 .6v14.8q0 1.4-1 .6l-5-4H3q-1 0-1-1V9q0-1 1-1Z" />
          <path d="M16 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>}
      </svg>
    </button>
    {error && <ReadingNotice language={reading.language}>{error}</ReadingNotice>}
  </>;
}
