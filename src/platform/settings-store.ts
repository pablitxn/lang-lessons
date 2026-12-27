import { DEFAULT_SETTINGS, TENSES, isLessonMode, isAppIcon, isSoundPack, tensesForLanguage, type SoundSettings } from '../contracts';
import { parseVoicePreferences, type AppSettings } from '../foundation/voice-preferences';

export const SETTINGS_KEY = 'lang-lessons.settings.v1';
export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
function defaults(): AppSettings {
  return { ...DEFAULT_SETTINGS, difficulty: { ...DEFAULT_SETTINGS.difficulty } };
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isLevel(value: unknown): value is 1 | 2 | 3 {
  return value === 1 || value === 2 || value === 3;
}
function parseSounds(value: Record<string, unknown>): SoundSettings | null {
  const field = (key: keyof SoundSettings) => Object.hasOwn(value, key) ? value[key] : DEFAULT_SETTINGS[key];
  const soundEnabled = field('soundEnabled');
  const soundPack = field('soundPack');
  const soundVolume = field('soundVolume');
  const navigationSounds = field('navigationSounds');
  const notificationSounds = field('notificationSounds');
  if (typeof soundEnabled !== 'boolean' || !isSoundPack(soundPack)
    || typeof soundVolume !== 'number' || !Number.isInteger(soundVolume) || soundVolume < 0 || soundVolume > 100
    || typeof navigationSounds !== 'boolean' || typeof notificationSounds !== 'boolean') return null;
  return { soundEnabled, soundPack, soundVolume, navigationSounds, notificationSounds };
}
/** Reconstruct allowed fields so extra stored values are never propagated. */
export function parseSettings(value: unknown): AppSettings | null {
  if (!isRecord(value)) return null;
  const sounds = parseSounds(value);
  const voices = parseVoicePreferences(value);
  if (!sounds || !voices) return null;
  const appIcon = Object.hasOwn(value, 'appIcon') ? value.appIcon : DEFAULT_SETTINGS.appIcon;
  if (!isAppIcon(appIcon) || value.schemaVersion !== 1 || typeof value.helpEnabled !== 'boolean'
    || (value.learningLanguage !== undefined && value.learningLanguage !== 'en' && value.learningLanguage !== 'fr')
    || (value.untimedHelp !== undefined && typeof value.untimedHelp !== 'boolean')
    || (value.theme !== undefined && (typeof value.theme !== 'string' || !['system', 'light', 'dark'].includes(value.theme)))
    || (value.sentenceTense !== undefined && value.sentenceTense !== 'all' && !TENSES.some(tense => tense === value.sentenceTense))
    || !isRecord(value.difficulty) || !isLevel(value.difficulty.grammar)
    || !isLevel(value.difficulty.vocabulary)
    || !isLessonMode(value.preferredMode, value.learningLanguage)) return null;
  return {
    ...sounds, ...voices,
    schemaVersion: 1, learningLanguage: value.learningLanguage === 'fr' ? 'fr' : 'en', helpEnabled: value.helpEnabled, untimedHelp: value.untimedHelp === true,
    difficulty: { grammar: value.difficulty.grammar, vocabulary: value.difficulty.vocabulary },
    preferredMode: value.preferredMode,
    theme: (value.theme as AppSettings['theme'] | undefined) ?? 'system', appIcon,
    sentenceTense: tensesForLanguage(value.learningLanguage === 'fr' ? 'fr' : 'en').some(tense => tense === value.sentenceTense) ? value.sentenceTense as AppSettings['sentenceTense'] : 'all',
  };
}
export function browserStorage(): StoragePort | undefined {
  try { return window.localStorage; } catch { return undefined; }
}
export function loadSettings(storage?: StoragePort): AppSettings {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    if (!raw || raw.length > 4096) return defaults();
    return parseSettings(JSON.parse(raw)) ?? defaults();
  } catch { return defaults(); }
}
export function saveSettings(settings: AppSettings, storage?: StoragePort): boolean {
  const safe = parseSettings(settings);
  if (!safe || !storage) return false;
  try { storage.setItem(SETTINGS_KEY, JSON.stringify(safe)); return true; } catch { return false; }
}
export function resetSettings(storage?: StoragePort): boolean {
  if (!storage) return false;
  try { storage.removeItem(SETTINGS_KEY); return true; } catch { return false; }
}
