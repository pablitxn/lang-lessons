import type { Difficulty, LearningLanguage, LessonMode, SentenceTenseSelection } from './curriculum';
import type { VoiceAdapter } from './voice';

export const APP_ICON_IDS = ['duo', 'pipo', 'orbita', 'lucero', 'librito', 'eco', 'brote', 'comillas', 'michi', 'vuelo'] as const;
export type AppIcon = typeof APP_ICON_IDS[number];
export function isAppIcon(value: unknown): value is AppIcon {
  return APP_ICON_IDS.some(id => id === value);
}

export const CUSTOM_SOUND_PACKS = ['bubble', 'paper', 'pebble', 'puff', 'spring'] as const;
export const LIBRARY_SOUND_PACKS = ['click', 'switch', 'snap', 'slide', 'pixel'] as const;
export const SOUND_PACKS = [...CUSTOM_SOUND_PACKS, ...LIBRARY_SOUND_PACKS] as const;
export type SoundPack = typeof SOUND_PACKS[number];
export const SOUND_FIELDS = ['soundEnabled', 'soundPack', 'soundVolume', 'navigationSounds', 'notificationSounds'] as const;
export interface SoundSettings {
  soundEnabled: boolean;
  soundPack: SoundPack;
  soundVolume: number;
  navigationSounds: boolean;
  notificationSounds: boolean;
}
export function isSoundPack(value: unknown): value is SoundPack {
  return SOUND_PACKS.some(id => id === value);
}

export interface LearnerSettings extends SoundSettings {
  schemaVersion: 1;
  learningLanguage: LearningLanguage;
  helpEnabled: boolean;
  untimedHelp: boolean;
  difficulty: Difficulty;
  preferredMode: LessonMode;
  theme: 'system' | 'light' | 'dark';
  appIcon: AppIcon;
  sentenceTense: SentenceTenseSelection;
}
/** Reversible local defaults; timers must be cancellable and tested with a fake clock. */
export const TIMING = {
  typingDebounceMs: 700,
  verbQuietPeriodMs: 1800,
  helpOfferMs: 8000,
  maxVoiceSessionSeconds: 600,
} as const;
export const DEFAULT_SETTINGS: LearnerSettings = {
  schemaVersion: 1, learningLanguage: 'en', helpEnabled: false, untimedHelp: false,
  difficulty: { grammar: 1, vocabulary: 1 }, preferredMode: 'verb-image', theme: 'system', appIcon: 'duo', sentenceTense: 'all',
  soundEnabled: false, soundPack: 'bubble', soundVolume: 60, navigationSounds: true, notificationSounds: true,
};
/** Feature entry points own their exercise state; root owns one continuous adapter. */
export interface LessonModuleProps {
  settings: LearnerSettings;
  voice: VoiceAdapter;
  sessionId: string;
  onComplete: (exerciseId: string) => void;
}
