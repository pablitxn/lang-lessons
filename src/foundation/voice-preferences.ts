import type { LearnerSettings } from '../contracts';
import { isTutorVoice, type TutorVoice } from './live-model';

export type ReadingSpeed = 'normal' | 'slow' | 'off';
export type ReadingVoice = 'device' | TutorVoice;
export type SituationVoice = 'auto' | TutorVoice;
export interface VoicePreferences {
  tutorVoice: TutorVoice;
  oneVoice: boolean;
  readingVoice: ReadingVoice;
  situationVoice: SituationVoice;
  readingSpeed: ReadingSpeed;
}

/** Missing leaves are valid for v1 accounts. Explicit defaults let users undo an earlier choice. */
export type AppSettings = LearnerSettings & Partial<VoicePreferences>;
export const VOICE_FIELDS = ['tutorVoice', 'oneVoice', 'readingVoice', 'situationVoice', 'readingSpeed'] as const;

export function parseVoicePreferences(input: Record<string, unknown>): Partial<VoicePreferences> | null {
  const values: Partial<VoicePreferences> = {};
  for (const field of VOICE_FIELDS) {
    if (!Object.hasOwn(input, field)) continue;
    const value = input[field];
    if (field === 'oneVoice') {
      if (typeof value !== 'boolean') return null;
      values.oneVoice = value;
    } else if (field === 'readingSpeed') {
      if (value !== 'normal' && value !== 'slow' && value !== 'off') return null;
      values.readingSpeed = value;
    } else if (field === 'readingVoice' && value === 'device') values.readingVoice = value;
    else if (field === 'situationVoice' && value === 'auto') values.situationVoice = value;
    else if (isTutorVoice(value)) values[field] = value;
    else return null;
  }
  return values;
}

export function resolveVoices(settings: AppSettings) {
  const tutor = settings.tutorVoice ?? 'calandria';
  return {
    tutor,
    reading: settings.oneVoice ? tutor : settings.readingVoice ?? 'device',
    situation: settings.oneVoice ? tutor : settings.situationVoice ?? 'auto',
    speed: settings.readingSpeed ?? 'normal',
  };
}
