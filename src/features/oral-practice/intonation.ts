/** Approximate relative pitch for visual self-review. Omit quiet and aperiodic windows. */
export function intonation(samples: Float32Array, sampleRate: number) {
  const stride = Math.max(1, Math.floor(sampleRate / 4000));
  const rate = sampleRate / stride;
  const signal = new Float32Array(Math.floor(samples.length / stride));
  // Smooth before decimation so upper harmonics have less influence on peak picking.
  let low = 0;
  let filtered = 0;
  const alpha = 1 - Math.exp(-2 * Math.PI * 550 / sampleRate);
  for (let i = 0; i < samples.length; i++) {
    low += alpha * (samples[i]! - low);
    filtered += alpha * (low - filtered);
    if ((i + 1) % stride === 0) signal[(i + 1) / stride - 1] = filtered;
  }
  const maxLag = Math.ceil(rate / 65);
  const minLag = Math.floor(rate / 500);
  const size = 3 * maxLag;
  const step = Math.max(Math.round(rate * .015), Math.ceil(signal.length / 200));
  const estimates: (number | null)[] = [];
  const scores = new Float32Array(maxLag + 2);
  for (let start = 0; start + size <= signal.length; start += step) {
    const frame = signal.slice(start, start + size);
    const mean = frame.reduce((sum, x) => sum + x, 0) / size;
    for (let i = 0; i < frame.length; i++) frame[i] = frame[i]! - mean;
    const power = frame.reduce((sum, x) => sum + x * x, 0);
    if (power / size < .000015) { estimates.push(null); continue; }
    for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
      let dot = 0, left = 0, right = 0;
      for (let i = lag; i < size; i++) {
        const a = frame[i]!, b = frame[i - lag]!;
        dot += a * b;
        left += a * a;
        right += b * b;
      }
      scores[lag] = dot / (Math.sqrt(left * right) || 1);
    }
    let period = 0;
    let best = .68;
    for (let lag = minLag; lag <= maxLag; lag++) {
      const prev = scores[lag - 1]!, value = scores[lag]!, next = scores[lag + 1]!;
      if (value <= prev || value < next || value < best) continue;
      // Prefer the first peak unless a later candidate is substantially stronger.
      best = value + .075;
      period = lag + .5 * (prev - next) / (prev - 2 * value + next);
    }
    estimates.push(period ? rate / period : null);
  }
  const voiced = estimates.filter((hz): hz is number => hz !== null).sort((a, b) => a - b);
  if (voiced.length < 5) return [];
  const center = voiced[Math.floor(voiced.length / 2)]!;
  // Relative semitones let two different voices compare movement in their own ranges.
  return estimates.slice(estimates.findIndex(Boolean), estimates.length - estimates.slice().reverse().findIndex(Boolean))
    .map(hz => hz ? 12 * Math.log2(hz / center) : null);
}
