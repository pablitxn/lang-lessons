import { intonation } from './intonation';

/** A volume envelope and active time span for self-comparison, never a pronunciation verdict. */
export function measureSignal(samples: Float32Array, sampleRate: number) {
  const block = Math.max(1, Math.round(sampleRate * .01));
  const levels: number[] = [];
  let peak = 0;
  for (let start = 0; start < samples.length; start += block) {
    const end = Math.min(start + block, samples.length);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i]! ** 2;
    const rms = Math.sqrt(sum / (end - start));
    levels.push(rms);
    peak = Math.max(peak, rms);
  }
  const threshold = Math.max(.003, peak * .055);
  const first = levels.findIndex(value => value >= threshold);
  let last = levels.length - 1;
  while (last >= 0 && levels[last]! < threshold) last--;
  const seconds = first < 0 ? 0 : (last - first + 1) * block / sampleRate;
  const bars = Array.from({ length: 64 }, (_, i) => {
    const from = Math.floor(levels.length * i / 64);
    const to = Math.ceil(levels.length * (i + 1) / 64);
    return peak < threshold ? 0 : Math.sqrt(Math.max(0, ...levels.slice(from, to)) / peak);
  });
  return { duration: samples.length / sampleRate, seconds, bars, contour: seconds >= .12 ? intonation(samples, sampleRate) : [] };
}

export async function inspectSound(source: string | Blob, signal: AbortSignal) {
  let blob: Blob;
  if (typeof source === 'string') {
    const response = await fetch(source, { signal });
    if (!response.ok) return;
    blob = await response.blob();
  } else blob = source;
  const bytes = await blob.arrayBuffer();
  if (signal.aborted) return;
  const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes);
  if (!signal.aborted) return measureSignal(audio.getChannelData(0), audio.sampleRate);
}
