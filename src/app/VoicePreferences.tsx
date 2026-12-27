import type { LearningLanguage } from '../contracts';
import { isTutorVoice, TUTOR_VOICES, voiceNames, type TutorVoice } from '../foundation/live-model';
import { resolveVoices, type AppSettings } from '../foundation/voice-preferences';
import { VoicePreview } from '../ui/ReadAloud';

// These are voice influences. The selected course still determines the spoken language.
const groups: readonly [string, string, TutorVoice[]][] = [
  ['French', 'Français', ['brise', 'sillage']],
  ['English · North America', 'Anglais · Amérique du Nord', ['gleam', 'meridian']],
  ['English · Britain', 'Anglais · Royaume-Uni', ['halo', 'vesper']],
  ['English · Australia', 'Anglais · Australie', ['pearl', 'quartz', 'ripple']],
  ['English · Ireland', 'Anglais · Irlande', ['willow', 'stone']],
  ['English · Southern US', 'Anglais · Sud des États-Unis', ['delta', 'cinder']],
  ['English · India', 'Anglais · Inde', ['aabha']],
  ['English · Philippines', 'Anglais · Philippines', ['beacon']],
  ['Spanish · Argentina', 'Espagnol · Argentine', ['calandria', 'compas', 'hornero']],
  ['Spanish · Mexico', 'Espagnol · Mexique', ['luciernaga', 'destello']],
  ['Spanish · Spain', 'Espagnol · Espagne', ['senda', 'lino']],
  ['Portuguese · Brazil', 'Portugais · Brésil', ['bossa', 'tempo']],
  ['Arabic · Egypt', 'Arabe · Égypte', ['yomna', 'nader']],
  ['German', 'Allemand', ['nuri', 'juni', 'flitz']],
  ['Hindi', 'Hindi', ['nira']],
  ['Japanese', 'Japonais', ['harema', 'shida']],
  ['Korean', 'Coréen', ['noeul', 'sandeul']],
  ['Mandarin Chinese', 'Chinois mandarin', ['bailin', 'tanyang']],
  ['Turkish', 'Turc', ['yaz', 'orkun']],
];

export function VoicePreferences({ settings, onChange }: { settings: AppSettings; onChange(next: AppSettings): void }) {
  const language = settings.learningLanguage;
  const french = language === 'fr';
  const t = (en: string, fr: string) => french ? fr : en;
  const { tutor, reading, situation, speed } = resolveVoices(settings);

  function picker(field: 'tutorVoice' | 'readingVoice' | 'situationVoice', label: string, sampleLanguage: LearningLanguage) {
    const value = field === 'tutorVoice' ? tutor : field === 'readingVoice' ? reading : situation;
    const preview = value === 'auto' ? 'brise' : value;
    const name = preview === 'device' ? t('Device voice', 'Voix de l’appareil') : voiceNames[preview];
    return <div className="voice-picker">
      <label htmlFor={field}>{label}</label>
      <select id={field} value={value} onChange={event => {
        const choice = event.currentTarget.value;
        if (isTutorVoice(choice) || field === 'readingVoice' && choice === 'device' || field === 'situationVoice' && choice === 'auto') {
          onChange({ ...settings, [field]: choice });
        }
      }}>
        {field === 'readingVoice' && <option value="device">{t('Device voice', 'Mon appareil')}</option>}
        {field === 'situationVoice' && <option value="auto">{t('By character', 'Par personnage')}</option>}
        {groups.map(([en, fr, voices]) => <optgroup key={en} label={t(en, fr)}>
          {voices.map(voice => <option value={voice} key={voice}>{voiceNames[voice]}</option>)}
        </optgroup>)}
      </select>
      <VoicePreview voice={preview} language={sampleLanguage} speed={field === 'readingVoice' ? speed : 'normal'}
        label={t(`Preview ${name} for ${label.toLowerCase()}`, `Écouter ${name} · ${label}`)} />
    </div>;
  }
  return <>
    <p className="muted voice-intro">{t(
      `Try ${TUTOR_VOICES.length} AI voices from OpenAI. Playing a sample uses API credit. Tutor changes apply on your next call.`,
      `Essaie les ${TUTOR_VOICES.length} voix IA d’OpenAI. Les extraits utilisent du crédit API. La voix du tuteur change au prochain appel.`,
    )}</p>
    <div className="voice-options">
      {picker('tutorVoice', t('Tutor voice', 'Voix du tuteur'), language)}
      <label className="check-label voice-link">
        <input type="checkbox" role="switch" checked={settings.oneVoice ?? false}
          onChange={event => onChange({ ...settings, oneVoice: event.currentTarget.checked })} />
        {t('Use the tutor voice everywhere', 'Utiliser la voix du tuteur partout')}
      </label>
      {!settings.oneVoice && <>
        {picker('readingVoice', t('Words and examples', 'Mots et exemples'), language)}
        {picker('situationVoice', t('French situations', 'Situations'), 'fr')}
      </>}
      <div className="voice-picker">
        <label htmlFor="readingSpeed">{t('Read aloud', 'Lecture à voix haute')}</label>
        <select id="readingSpeed" value={speed} aria-describedby="reading-note" onChange={event => {
          const choice = event.currentTarget.value;
          if (choice === 'normal' || choice === 'slow' || choice === 'off') onChange({ ...settings, readingSpeed: choice });
        }}>
          <option value="normal">{t('Normal speed', 'Vitesse normale')}</option>
          <option value="slow">{t('Slow', 'Lentement')}</option>
          <option value="off">{t('Hide buttons', 'Masquer les boutons')}</option>
        </select>
      </div>
    </div>
    <p className="muted setting-note" id="reading-note">{t(
      'OpenAI reads course material only. Your own writing and corrections always use a voice on your device.',
      'Les voix d’OpenAI lisent les textes du cours. Tes propres phrases et leurs corrections sont toujours lues par ton appareil.',
    )}</p>
  </>;
}
