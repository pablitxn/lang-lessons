import { copyFor } from '../ui/course-copy';
import type { LearningLanguage } from '../contracts';
import { isTutorVoice, TUTOR_VOICES, voiceNames, type TutorVoice } from '../foundation/live-model';
import { resolveVoices, type AppSettings } from '../foundation/voice-preferences';
import { VoicePreview } from '../ui/ReadAloud';

// These are voice influences. The selected course still determines the spoken language.
const groups: readonly [string, string, string, TutorVoice[]][] = [
  ['French', 'Français', 'Francês', ['brise', 'sillage']],
  ['English · North America', 'Anglais · Amérique du Nord', 'Inglês · América do Norte', ['gleam', 'meridian']],
  ['English · Britain', 'Anglais · Royaume-Uni', 'Inglês · Reino Unido', ['halo', 'vesper']],
  ['English · Australia', 'Anglais · Australie', 'Inglês · Austrália', ['pearl', 'quartz', 'ripple']],
  ['English · Ireland', 'Anglais · Irlande', 'Inglês · Irlanda', ['willow', 'stone']],
  ['English · Southern US', 'Anglais · Sud des États-Unis', 'Inglês · Sul dos EUA', ['delta', 'cinder']],
  ['English · India', 'Anglais · Inde', 'Inglês · Índia', ['aabha']],
  ['English · Philippines', 'Anglais · Philippines', 'Inglês · Filipinas', ['beacon']],
  ['Spanish · Argentina', 'Espagnol · Argentine', 'Espanhol · Argentina', ['calandria', 'compas', 'hornero']],
  ['Spanish · Mexico', 'Espagnol · Mexique', 'Espanhol · México', ['luciernaga', 'destello']],
  ['Spanish · Spain', 'Espagnol · Espagne', 'Espanhol · Espanha', ['senda', 'lino']],
  ['Portuguese · Brazil', 'Portugais · Brésil', 'Português · Brasil', ['bossa', 'tempo']],
  ['Arabic · Egypt', 'Arabe · Égypte', 'Árabe · Egito', ['yomna', 'nader']],
  ['German', 'Allemand', 'Alemão', ['nuri', 'juni', 'flitz']],
  ['Hindi', 'Hindi', 'Hindi', ['nira']],
  ['Japanese', 'Japonais', 'Japonês', ['harema', 'shida']],
  ['Korean', 'Coréen', 'Coreano', ['noeul', 'sandeul']],
  ['Mandarin Chinese', 'Chinois mandarin', 'Chinês mandarim', ['bailin', 'tanyang']],
  ['Turkish', 'Turc', 'Turco', ['yaz', 'orkun']],
];

export function VoicePreferences({ settings, onChange }: { settings: AppSettings; onChange(next: AppSettings): void }) {
  const language = settings.learningLanguage;
  const t = copyFor(language);
  const { tutor, reading, situation, speed } = resolveVoices(settings);

  function picker(field: 'tutorVoice' | 'readingVoice' | 'situationVoice', label: string, sampleLanguage: LearningLanguage) {
    const value = field === 'tutorVoice' ? tutor : field === 'readingVoice' ? reading : situation;
    const preview = value === 'auto' ? (sampleLanguage === 'pt' ? 'bossa' : 'brise') : value;
    const name = preview === 'device' ? t('Device voice', 'Voix de l’appareil', 'Voz do dispositivo') : voiceNames[preview];
    return <div className="voice-picker">
      <label htmlFor={field}>{label}</label>
      <select id={field} value={value} onChange={event => {
        const choice = event.currentTarget.value;
        if (isTutorVoice(choice) || field === 'readingVoice' && choice === 'device' || field === 'situationVoice' && choice === 'auto') {
          onChange({ ...settings, [field]: choice });
        }
      }}>
        {field === 'readingVoice' && <option value="device">{t('Device voice', 'Mon appareil', 'Voz do dispositivo')}</option>}
        {field === 'situationVoice' && <option value="auto">{t('By character', 'Par personnage', 'Por personagem')}</option>}
        {groups.map(([en, fr, pt, voices]) => <optgroup key={en} label={t(en, fr, pt)}>
          {voices.map(voice => <option value={voice} key={voice}>{voiceNames[voice]}</option>)}
        </optgroup>)}
      </select>
      <VoicePreview voice={preview} language={sampleLanguage} speed={field === 'readingVoice' ? speed : 'normal'}
        label={t(`Preview ${name} for ${label.toLowerCase()}`, `Écouter ${name} · ${label}`, `Ouvir ${name} para ${label.toLowerCase()}`)} />
    </div>;
  }
  return <>
    <p className="muted voice-intro">{t(
      `Try ${TUTOR_VOICES.length} AI voices from OpenAI. Playing a sample uses API credit. Tutor changes apply on your next call.`,
      `Essaie les ${TUTOR_VOICES.length} voix IA d’OpenAI. Les extraits utilisent du crédit API. La voix du tuteur change au prochain appel.`, `Experimente as ${TUTOR_VOICES.length} vozes de IA da OpenAI. Ouvir uma amostra consome créditos da API. A nova voz do tutor entra em vigor na próxima chamada.`)}</p>
    <div className="voice-options">
      {picker('tutorVoice', t('Tutor voice', 'Voix du tuteur', 'Voz do tutor'), language)}
      <label className="check-label voice-link">
        <input type="checkbox" role="switch" checked={settings.oneVoice ?? false}
          onChange={event => onChange({ ...settings, oneVoice: event.currentTarget.checked })} />
        {t('Use the tutor voice everywhere', 'Utiliser la voix du tuteur partout', 'Usar a voz do tutor em tudo')}
      </label>
      {!settings.oneVoice && <>
        {picker('readingVoice', t('Words and examples', 'Mots et exemples', 'Palavras e exemplos'), language)}
        {picker('situationVoice', t('Situation dialogues', 'Situations', 'Situações'), language === 'pt' ? 'pt' : 'fr')}
      </>}
      <div className="voice-picker">
        <label htmlFor="readingSpeed">{t('Read aloud', 'Lecture à voix haute', 'Ler em voz alta')}</label>
        <select id="readingSpeed" value={speed} aria-describedby="reading-note" onChange={event => {
          const choice = event.currentTarget.value;
          if (choice === 'normal' || choice === 'slow' || choice === 'off') onChange({ ...settings, readingSpeed: choice });
        }}>
          <option value="normal">{t('Normal speed', 'Vitesse normale', 'Velocidade normal')}</option>
          <option value="slow">{t('Slow', 'Lentement', 'Devagar')}</option>
          <option value="off">{t('Hide buttons', 'Masquer les boutons', 'Ocultar botões')}</option>
        </select>
      </div>
    </div>
    <p className="muted setting-note" id="reading-note">{t(
      'OpenAI reads course material only. Your own writing and corrections always use a voice on your device.',
      'Les voix d’OpenAI lisent les textes du cours. Tes propres phrases et leurs corrections sont toujours lues par ton appareil.', 'A OpenAI lê apenas o material do curso. Seus textos e correções usam a voz do dispositivo.')}</p>
  </>;
}
