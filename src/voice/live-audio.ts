export const LIVE_AUDIO_HEADROOM_MS = 35;

export interface HeldSpeech {
  delayMs: number;
  release(): boolean;
  hasSignal?(): boolean;
  discard(): void;
}

// Some browsers stop updating incoming energy while the HTML player is
// muted. Sample the already released Web Audio output on the same cadence.
function outputMeter(audio: AudioContext, gate: GainNode) {
  try {
    const meter = audio.createAnalyser();
    meter.fftSize = 4096;
    const samples = new Float32Array(meter.fftSize);
    gate.connect(meter);
    return () => {
      meter.getFloatTimeDomainData(samples);
      return samples.some(value => Math.abs(value) > 0.018);
    };
  } catch { return undefined; }
}

/** Hold only this remote line. Set the final delay while muted, so releasing
 * after a short check does not add the entire safety window to every turn. */
export function holdSpeech(audio: AudioContext, track: MediaStreamTrack, windowMs = 600): HeldSpeech {
  const source = audio.createMediaStreamSource(new MediaStream([track]));
  const delay = audio.createDelay(windowMs / 1000);
  const gate = audio.createGain();
  const hasSignal = outputMeter(audio, gate);
  delay.delayTime.value = windowMs / 1000;
  gate.gain.value = 0;
  const start = audio.currentTime;
  source.connect(delay);
  delay.connect(gate);
  gate.connect(audio.destination);
  let closed = false, released = false;
  return {
    delayMs: windowMs,
    ...(hasSignal && { hasSignal }),
    release() {
      const elapsed = (audio.currentTime - start) * 1000;
      if (closed || released || audio.state !== 'running' || elapsed >= windowMs - 50) return false;
      released = true;
      this.delayMs = Math.ceil(elapsed) + LIVE_AUDIO_HEADROOM_MS;
      delay.delayTime.value = this.delayMs / 1000;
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
    /** Resume within the learner's click, before asynchronous readiness and SDP. */
    activate() {
      try {
        context ??= new AudioContext({ latencyHint: 'interactive' });
        if (context.state === 'suspended') void context.resume().catch(() => {});
      } catch { /* The unbuffered player can still wait for validated lines. */ }
    },
    available() {
      try {
        context ??= new AudioContext({ latencyHint: 'interactive' });
        return context.state === 'running';
      } catch { return false; }
    },
    hold(track: MediaStreamTrack, windowMs?: number) {
      try {
        if (this.available() && context) return holdSpeech(context, track, windowMs);
      } catch { /* Leave early speech muted if the device cannot buffer it. */ }
    },
    dispose() {
      const previous = context;
      context = undefined;
      void previous?.close().catch(() => {});
    },
  };
}
