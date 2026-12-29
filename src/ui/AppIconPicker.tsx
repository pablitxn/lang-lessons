import { useId } from 'react';
import { copyFor } from './course-copy';
import { APP_ICON_IDS, DEFAULT_SETTINGS, type LearningLanguage, type AppIcon } from '../contracts';
import { appIconUrl, iconNames } from './app-icons';
import { Icon } from './Icon';
import './app-icon-picker.css';

export function AppIconPicker({ value, language = 'en', onChange }: {
  value: AppIcon;
  language?: LearningLanguage;
  onChange(icon: AppIcon): void;
}) {
  const text = copyFor(language);
  const id = useId();
  const fallback = DEFAULT_SETTINGS.appIcon;
  return <div className="app-icon-picker">
    <div className="app-icon-heading">
      <h4 id={id}>{text('App icon', 'Icône de l’application', 'Ícone do aplicativo')}</h4>
      <button type="button" disabled={value === fallback} onClick={() => onChange(fallback)}>
        {text('Reset to Dúo', 'Rétablir Dúo', 'Restaurar Dúo')}
      </button>
    </div>
    <p className="muted" id={id + '-note'}>
      {text('Shown in the header and browser tab.', 'Elle apparaît dans l’en-tête et dans l’onglet du navigateur.', 'Aparece no cabeçalho e na aba do navegador.')}
    </p>
    <div className="app-icon-choices" role="radiogroup" aria-labelledby={id} aria-describedby={id + '-note'}>
      {APP_ICON_IDS.map(icon => <label key={icon}>
        <input type="radio" name={id} value={icon} checked={value === icon} onChange={() => onChange(icon)} />
        <img src={appIconUrl(icon)} width="48" height="48" alt="" />
        <span>{iconNames[icon]}</span>
        {value === icon && <span className="app-icon-tick" aria-hidden="true"><Icon name="check" size={13} /></span>}
      </label>)}
    </div>
  </div>;
}
