export interface HeldSpeech {
  delayMs: number;
  release(): boolean;
  discard(): void;
}

/** Reuse the call's running player only when Live is a syllable early.
 * The delay node retains a bounded window in memory. A missed deadline
 * discards the entire line rather than starting in the middle of a word. */
export function holdSpeech(audio: AudioContext, track: MediaStreamTrack): HeldSpeech {
  const source = audio.createMediaStreamSource(new MediaStream([track]));
  const delay = audio.createDelay(0.6);
  const gate = audio.createGain();
  delay.delayTime.value = 0.6;
  gate.gain.value = 0;
  const deadline = audio.currentTime + 0.55;
  source.connect(delay);
  delay.connect(gate);
  gate.connect(audio.destination);
  let closed = false;
  return {
    delayMs: 600,
    release() {
      if (closed || audio.state !== 'running' || audio.currentTime >= deadline) return false;
      gate.gain.value = 1;
      return true;
    },
    discard() {
      closed = true;
      gate.disconnect();
      delay.disconnect();
      source.disconnect();
    },
  };
}

/** The optional delay line only holds audio from this call's remote track. */
export function createLiveBuffer() {
  let context: AudioContext | undefined;
  return {
    hold(track: MediaStreamTrack) {
      try {
        context ??= new AudioContext({ latencyHint: 'interactive' });
        if (context.state === 'running') return holdSpeech(context, track);
      } catch { /* Leave early speech muted if the device cannot buffer it. */ }
    },
    dispose() { void context?.close().catch(() => {}); },
  };
}
