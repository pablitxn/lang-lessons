import { CUSTOM_SOUND_PACKS, DEFAULT_SETTINGS, type SoundPack, type SoundSettings } from '../contracts';

const cues = ['navigate', 'back', 'select', 'success', 'notification'] as const;
export type SoundCue = typeof cues[number];
interface Clip { bytes: Promise<ArrayBuffer>; decoded?: Promise<AudioBuffer> }

export function soundUrl(pack: SoundPack, cue: SoundCue) {
  const collection = CUSTOM_SOUND_PACKS.some(id => id === pack) ? 'custom' : 'library';
  return `/sounds/${collection}/${pack}/${cue}.wav`;
}

export function soundAllowed(settings: SoundSettings, cue: SoundCue) {
  return settings.soundEnabled && settings.soundVolume > 0 &&
    (cue === 'notification' || cue === 'success' ? settings.notificationSounds : settings.navigationSounds);
}

/** One lazy audio context per learner workspace. Never share the tutor's media stream. */
export function createInterfaceSounds() {
  let settings: SoundSettings = DEFAULT_SETTINGS;
  let context: AudioContext | undefined;
  let active: { cue: SoundCue; pack: SoundPack; volume: number; preview: boolean; source?: AudioBufferSourceNode } | undefined;
  const clips = new Map<string, Clip>();
  const holds = new Set<symbol>();
  const listeners = new Set<() => void>();
  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  function stop() {
    active?.source?.stop();
    active = undefined;
  }
  function stopPreview() {
    if (active?.preview) stop();
  }
  function close() {
    stop();
    clips.clear();
    void context?.close().catch(() => {});
    context = undefined;
  }
  function configure(next: SoundSettings) {
    const previous = settings;
    settings = next;
    if (!next.soundEnabled) { close(); return; }
    if (active && (next.soundPack !== active.pack || next.soundVolume !== active.volume || !soundAllowed(next, active.cue))) stop();
    // Prepare only newly enabled cues in the chosen set. No audio device opens on page load.
    for (const cue of cues) {
      if (soundAllowed(next, cue) && (previous.soundPack !== next.soundPack || !soundAllowed(previous, cue))) {
        clip(soundUrl(next.soundPack, cue));
      }
    }
  }
  function pause() {
    const token = Symbol();
    holds.add(token);
    stop();
    if (holds.size === 1) listeners.forEach(listener => listener());
    return () => {
      if (holds.delete(token) && !holds.size) listeners.forEach(listener => listener());
    };
  }
  function clip(url: string) {
    const cached = clips.get(url);
    if (cached) return cached;
    const bytes = fetch(url).then(response => {
      if (!response.ok) throw new Error('Sound unavailable');
      return response.arrayBuffer();
    });
    const result: Clip = { bytes };
    clips.set(url, result);
    void bytes.catch(() => { if (clips.get(url) === result) clips.delete(url); });
    return result;
  }
  function buffer(audio: AudioContext, url: string) {
    const file = clip(url);
    return file.decoded ??= file.bytes.then(data => audio.decodeAudioData(data)).catch(error => {
      if (clips.get(url) === file) clips.delete(url);
      throw error;
    });
  }
  // An explicit preview may use the choice from this gesture before React commits it.
  async function play(cue: SoundCue, preview?: SoundSettings) {
    const choice = preview ?? settings;
    if (holds.size || !soundAllowed(choice, cue) || document.hidden) return;
    stop();
    const request = { cue, pack: choice.soundPack, volume: choice.soundVolume, preview: Boolean(preview) };
    active = request;
    const started = performance.now();
    try {
      const audio = context ??= new AudioContext({ latencyHint: 'interactive' });
      const [decoded] = await Promise.all([
        buffer(audio, soundUrl(request.pack, cue)),
        audio.state === 'running' ? undefined : audio.resume(),
      ]);
      if (active !== request || document.hidden) return;
      // A requested preview can wait for a slow download. A late tap would feel unrelated.
      if (audio.state !== 'running' || performance.now() - started > (preview ? 5000 : 800)) {
        active = undefined;
        return false;
      }
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      gain.gain.value = request.volume / 100;
      source.buffer = decoded;
      source.connect(gain).connect(audio.destination);
      source.onended = () => { if (active === request) active = undefined; };
      active.source = source;
      source.start();
      return true;
    } catch {
      if (active !== request) return;
      active = undefined;
      return false;
    }
  }
  function mount() {
    const visibility = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', stop);
      settings = DEFAULT_SETTINGS;
      close();
    };
  }
  return { configure, play, pause, mount, stopPreview, subscribe, isPaused: () => holds.size > 0 };
}
