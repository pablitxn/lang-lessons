import { Icon } from '../../ui/Icon';
import type { KeyboardEvent } from 'react';
import { avatarPath, backgrounds, collections, defaultAvatar, faces, type AvatarChoice } from './avatars';
import './profile-avatar.css';

/** Keep Tab for moving between groups and mirror the displayed rows on narrow screens. */
function navigateChoices(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !(event.target instanceof HTMLButtonElement)) return;
  if (!['Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  const columns = buttons.filter(button => button.offsetTop === buttons[0]!.offsetTop).length;
  const step = columns < buttons.length ? columns : 1;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
    : index + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : event.key === 'ArrowLeft' ? -1 : 1);
  const target = buttons[(next + buttons.length) % buttons.length]!;
  event.preventDefault();
  target.focus();
  target.click();
}

export function AvatarPicker({ choice, disabled, french, onSelect }: {
  choice: AvatarChoice | null;
  disabled: boolean;
  french: boolean;
  onSelect: (choice: AvatarChoice) => void;
}) {
  const shuffleLabel = french ? 'Choisir un avatar au hasard' : 'Shuffle avatar';
  const colorLabel = french ? 'Arrière-plan' : 'Background';
  const swatch = backgrounds.find(item => item.color === choice?.color);
  const style = faces.find(preset => preset.face === choice?.face)?.collection ?? defaultAvatar.collection;
  const visible = faces.filter(preset => preset.collection === style);
  const position = Math.max(0, visible.findIndex(preset => preset.face === choice?.face));
  function shuffle() {
    const options = faces.filter(({ face }) => face !== choice?.face);
    const { face } = options[Math.floor(Math.random() * options.length)]!;
    const { color } = backgrounds[Math.floor(Math.random() * backgrounds.length)]!;
    onSelect({ face, color });
  }

  return <div className="avatar-picker">
    <div className="avatar-picker-heading">
      <strong>Avatar</strong>
      <span role="status" className="sr-only">{choice && swatch && `${choice.face}, ${french ? swatch.fr : swatch.en}`}</span>
      <button type="button" className="avatar-shuffle" aria-label={shuffleLabel} title={shuffleLabel} onClick={shuffle} disabled={disabled}>
        <Icon name="shuffle" size={25} />
      </button>
    </div>
    <div role="group" aria-label={french ? 'Style d’avatar' : 'Avatar style'} className="avatar-styles" onKeyDown={navigateChoices}>
      {collections.map(collection => <button key={collection.name} type="button"
        aria-pressed={collection.name === style} tabIndex={collection.name === style ? 0 : -1} disabled={disabled}
        onClick={() => onSelect({ face: collection.faces[position]!, color: choice?.color ?? defaultAvatar.color })}>
        {collection.name}
      </button>)}
    </div>
    <div role="group" aria-label="Avatar" className="avatar-faces" onKeyDown={navigateChoices}>
      {visible.map((preset, index) => {
        const { face } = preset;
        const selected = choice?.face === face;
        const preview = selected ? choice : preset;
        return <button type="button" key={face} aria-label={face} title={face} aria-pressed={selected} tabIndex={position === index ? 0 : -1} disabled={disabled}
          onClick={() => onSelect(preview)}>
          <img alt="" src={avatarPath(face)} style={{ backgroundColor: preview.color }} />
        </button>;
      })}
    </div>
    <strong>{colorLabel}</strong>
    {!choice && <p className="avatar-color-hint">{french ? 'Choisis un avatar pour changer l’arrière-plan.' : 'Choose an avatar to change the background.'}</p>}
    <div role="group" aria-label={colorLabel} className="avatar-colors" onKeyDown={navigateChoices}>
      {backgrounds.map(({ color, en, fr }) => <button type="button" key={color} aria-label={french ? fr : en} title={french ? fr : en}
        aria-pressed={choice?.color === color} tabIndex={choice?.color === color ? 0 : -1} disabled={disabled || !choice} onClick={() => choice && onSelect({ face: choice.face, color })}>
        <span style={{ backgroundColor: color }} />
      </button>)}
    </div>
  </div>;
}
