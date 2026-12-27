import { situationLines } from '../../content/situation-lines';
import type { SituationVoice } from '../../foundation/voice-preferences';
import { createLessonAudio } from '../../platform/lesson-audio';

export function createSituationPlayer() {
  const audio = createLessonAudio();
  return {
    clear: audio.clear,
    async play(sessionId: string, text: string, voice: SituationVoice, signal: AbortSignal, started: () => void) {
      const match = [...situationLines].find(([, line]) => line.text === text);
      if (!match) throw new Error('Unknown situation line.');
      await audio.play({ sessionId, lineId: match[0], ...(voice !== 'auto' && { voice }) }, signal, started);
    },
  };
}
