import type { SoundDrill } from '../../content/oral-practice';

/** Select one of each pair before playback. Replays always keep the same target. */
export function listeningRound(sounds: readonly SoundDrill[], random = Math.random) {
  const round = sounds.map(drill => ({ drill, target: random() < .5 ? 0 : 1 }));
  for (let i = round.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [round[i], round[j]] = [round[j]!, round[i]!];
  }
  return round;
}
