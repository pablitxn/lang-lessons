import { Icon } from '../../ui/Icon';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { Notice } from '../../ui/Notice';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { CurrentUser, LearningLanguage } from '../../contracts';
import { prepareProfilePhoto } from './profile-photo';
import { AvatarPicker } from './AvatarPicker';
import { defaultAvatar, matchAvatar, prepareAvatar, type AvatarChoice } from './avatars';

export interface ProfileSettingsProps {
  language?: LearningLanguage;
  user: CurrentUser;
  onSave: (input: { name: string; image: string | null }, signal: AbortSignal) => Promise<CurrentUser>;
  onUpdated: (user: CurrentUser) => void;
}

export function ProfileSettings(props: ProfileSettingsProps) {
  return <ProfileEditor key={props.user.id} {...props} />;
}

const photoMessages = new Map([
  ['Choose a JPG, PNG or WebP photo.', 'Elegí una foto JPG, PNG o WebP.'],
  ['Choose a photo smaller than 10 MB.', 'Elegí una foto de menos de 10 MB.'],
  ['This photo could not be opened. Choose another file.', 'No se pudo abrir la foto. Elegí otro archivo.'],
  ['This photo could not be prepared. Please try another browser.', 'No se pudo preparar la foto. Probá con otro navegador.'],
  ['This photo is too detailed to save. Choose a smaller photo.', 'La foto es demasiado grande para guardar. Elegí una más pequeña.'],
]);

function ProfileEditor({ user, onSave, onUpdated, language }: ProfileSettingsProps) {
  const text = (en: string, es: string) => language === 'fr' ? es : en;
  const sounds = useInterfaceSounds();
  const [saved, setSaved] = useState({ name: user.name ?? '', image: user.image ?? null });
  const [name, setName] = useState(saved.name);
  const [image, setImage] = useState(saved.image);
  const [avatar, setAvatar] = useState<AvatarChoice | null>(null);
  const [savedAvatar, setSavedAvatar] = useState<AvatarChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<AvatarChoice | File | null>(null);
  const preparing = pending !== null;
  const [photoError, setPhotoError] = useState('');
  const [feedback, setFeedback] = useState<'saved' | 'failed' | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const photoRequest = useRef<AbortController | null>(null);
  const saveRequest = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const nameId = useId(); const photoId = useId(); const hintId = useId();
  const photoErrorId = useId(); const nameErrorId = useId();
  const displayName = name.trim();
  const changed = displayName !== saved.name || image !== saved.image;
  const invalidName = !displayName || displayName.length > 80 || /[\u0000-\u001f\u007f]/u.test(displayName);
  const showNameError = invalidName && (changed || name !== saved.name);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; photoRequest.current?.abort(); saveRequest.current?.abort(); };
  }, []);

  useEffect(() => {
    if (!saved.image?.startsWith('data:image/png;base64,') || savedAvatar) return;
    const request = new AbortController();
    void matchAvatar(saved.image, request.signal).then(choice => {
      if (!request.signal.aborted) setSavedAvatar(choice);
    }).catch(() => { /* Keep the saved image as a regular photo if recognition fails. */ });
    return () => request.abort();
  }, [saved.image, savedAvatar]);

  function cancelPhoto() {
    photoRequest.current?.abort(); photoRequest.current = null; setPending(null); setPhotoError('');
    if (photoInput.current) photoInput.current.value = '';
  }
  async function choosePhoto(source: File | AvatarChoice) {
    if (saveRequest.current) return;
    photoRequest.current?.abort();
    const request = new AbortController(); photoRequest.current = request;
    setPending(source); setPhotoError(''); setFeedback(null);
    try {
      const next = source instanceof File
        ? await prepareProfilePhoto(source, request.signal)
        : await prepareAvatar(source, request.signal);
      if (!mounted.current || request.signal.aborted || photoRequest.current !== request) return;
      setImage(next); setAvatar(source instanceof File ? null : source);
    } catch (error) {
      if (!mounted.current || request.signal.aborted || photoRequest.current !== request) return;
      const message = error instanceof Error ? error.message : '';
      const translation = photoMessages.get(message);
      setPhotoError(translation ? text(message, translation) : text('This photo could not be prepared. Choose another file.', 'No se pudo preparar la foto. Elegí otro archivo.'));
    } finally {
      if (mounted.current && photoRequest.current === request) { photoRequest.current = null; setPending(null); }
    }
  }
  function cancelChanges() {
    if (saveRequest.current) return;
    cancelPhoto(); setName(saved.name); setImage(saved.image); setAvatar(null); setFeedback(null);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveRequest.current || photoRequest.current || !changed) return;
    if (invalidName) { nameField.current?.focus(); return; }
    const request = new AbortController(); saveRequest.current = request;
    setSaving(true); setFeedback(null);
    try {
      const updated = await onSave({ name: displayName, image }, request.signal);
      if (!mounted.current || request.signal.aborted || saveRequest.current !== request) return;
      if (updated.id !== user.id) throw new Error('Profile identity mismatch.');
      const next = { name: updated.name ?? displayName, image: updated.image ?? null };
      setSavedAvatar(next.image && next.image === image ? selectedAvatar : null);
      setSaved(next); setName(next.name); setImage(next.image); setAvatar(null);
      setPhotoError(''); setFeedback('saved'); onUpdated(updated);
      void sounds?.play('success');
    } catch {
      if (mounted.current && !request.signal.aborted && saveRequest.current === request) {
        setFeedback('failed');
        void sounds?.play('notification');
      }
    } finally {
      if (mounted.current && saveRequest.current === request) { saveRequest.current = null; setSaving(false); }
    }
  }
  const selectedAvatar = !image ? defaultAvatar : avatar ?? (image === saved.image ? savedAvatar : null);
  function chooseAvatar(next: AvatarChoice) {
    if (selectedAvatar?.face === next.face && selectedAvatar.color === next.color) {
      cancelPhoto();
      return;
    }
    void choosePhoto(next);
  }
  const removeLabel = text('Remove photo', 'Quitar foto');
  return <form className="profile-settings" aria-label={text('Your profile', 'Tu perfil')} aria-busy={saving || preparing} onSubmit={save}>
    <div className="profile-photo-field">
      <div className="profile-photo-preview">{image ? <img src={image} alt={text('Your profile photo', 'Tu foto de perfil')} /> : <span className="avatar-default" role="img" aria-label={text('Default avatar', 'Avatar predeterminado')} />}</div>
      <div className="profile-photo-controls">
        <div className="profile-photo-actions">
          <label className="sr-only" htmlFor={photoId}>{text('Profile photo', 'Foto de perfil')}</label>
          <input hidden ref={photoInput} id={photoId} type="file" accept="image/jpeg,image/png,image/webp" aria-describedby={hintId} disabled={saving}
            onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void choosePhoto(file); }} />
          <button ref={photoButton} type="button" className="quiet-button profile-photo-picker" aria-describedby={photoError ? [hintId, photoErrorId].join(' ') : hintId} disabled={saving} onClick={() => photoInput.current?.click()}>
            <Icon name="camera" size={21} />
            {image ? text('Change photo', 'Cambiar foto') : text('Choose photo', 'Elegir foto')}
          </button>
          {(image || preparing) && <button type="button" className="quiet-button profile-photo-remove" disabled={saving}
            aria-label={removeLabel} title={removeLabel} onClick={() => { cancelPhoto(); setImage(null); setAvatar(null); setFeedback(null); photoButton.current?.focus(); }}>
            <Icon name="close" size={15} />
            <span>{removeLabel}</span>
          </button>}
        </div>
        <p id={hintId} className="profile-photo-hint">{preparing ? <strong role="status">{text('Preparing photo…', 'Preparando foto…')}</strong>
          : <>{text('JPG, PNG or WebP', 'JPG, PNG o WebP')} <span>{text('Max 10 MB', 'Máximo 10 MB')}</span></>}</p>
      </div>
    </div>
    {photoError && <Notice id={photoErrorId} tone="error">{photoError}</Notice>}
    <div className="profile-display-name">
      <label htmlFor={nameId}>{text('Name', 'Nombre')}</label>
      <input id={nameId} ref={nameField} name="name" autoComplete="name" required maxLength={80} value={name} disabled={saving}
        aria-invalid={showNameError} aria-describedby={showNameError ? nameErrorId : undefined}
        onChange={event => { setName(event.target.value); setFeedback(null); }} />
      {showNameError && <p id={nameErrorId} className="profile-name-error" role="alert">
        {text('Enter a name with 1–80 characters.', 'Ingresá un nombre de entre 1 y 80 caracteres.')}
      </p>}
    </div>
    <AvatarPicker choice={pending && 'face' in pending ? pending : selectedAvatar}
      disabled={saving} spanish={language === 'fr'} onSelect={chooseAvatar} />
    <div className="profile-form-actions">
      <button type="submit" className="primary-button" disabled={saving || preparing || !changed || invalidName}>{saving ? text('Saving…', 'Guardando…') : text('Save profile', 'Guardar perfil')}</button>
      <button type="button" className="quiet-button" disabled={saving || (!changed && !preparing && !photoError && name === saved.name)} onClick={cancelChanges}>{text('Cancel changes', 'Cancelar cambios')}</button>
    </div>
    {feedback === 'failed' && <Notice tone="error">{text('We couldn’t confirm the save. Your changes are still here. Try again.', 'No se pudo confirmar el guardado. Tus cambios siguen acá. Volvé a intentarlo.')}</Notice>}
    {feedback === 'saved' && <Notice tone="success">{text('Profile saved.', 'Perfil guardado.')}</Notice>}
  </form>;
}
