import type { SituationLanguage } from '../../content/situation-choices';
import { situationLines } from '../../content/situation-lines';
import type { SituationVoice } from '../../foundation/voice-preferences';
import { createLessonAudio } from '../../platform/lesson-audio';

export function createSituationPlayer(language: SituationLanguage) {
  const audio = createLessonAudio();
  return {
    clear: audio.clear,
    async play(sessionId: string, text: string, voice: SituationVoice, signal: AbortSignal, started: () => void) {
      const match = [...situationLines].find(([, line]) => line.language === language && line.text === text);
      if (!match) throw new Error('Unknown situation line.');
      await audio.play({ sessionId, lineId: match[0], ...(voice !== 'auto' && { voice }) }, signal, started);
    },
  };
}
