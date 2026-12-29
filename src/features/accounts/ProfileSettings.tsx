import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { copyFor } from '../../ui/course-copy';
import { Icon } from '../../ui/Icon';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { Notice } from '../../ui/Notice';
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

const photoMessages = new Map<string, [string, string]>([
  ['Choose a JPG, PNG or WebP photo.', ['Choisis une photo au format JPG, PNG ou WebP.', 'Escolha uma foto JPG, PNG ou WebP.']],
  ['Choose a photo smaller than 10 MB.', ['Choisis une photo de moins de 10 Mo.', 'Escolha uma foto com menos de 10 MB.']],
  ['This photo could not be opened. Choose another file.', ['Impossible d’ouvrir cette photo. Choisis un autre fichier.', 'Não foi possível abrir a foto. Escolha outro arquivo.']],
  ['This photo could not be prepared. Please try another browser.', ['Impossible de préparer cette photo. Essaie avec un autre navigateur.', 'Não foi possível preparar a foto. Tente outro navegador.']],
  ['This photo is too detailed to save. Choose a smaller photo.', ['Cette photo est trop volumineuse. Choisis-en une plus petite.', 'A foto é grande demais para salvar. Escolha uma foto menor.']],
]);

function ProfileEditor({ user, onSave, onUpdated, language }: ProfileSettingsProps) {
  const text = copyFor(language);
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
      setPhotoError(translation ? text(message, ...translation) : text('This photo could not be prepared. Choose another file.', 'Impossible de préparer la photo. Choisis un autre fichier.', 'Não foi possível preparar a foto. Escolha outro arquivo.'));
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
  const removeLabel = text('Remove photo', 'Retirer la photo', 'Remover foto');
  return <form className="profile-settings" aria-label={text('Your profile', 'Ton profil', 'Seu perfil')} aria-busy={saving || preparing} onSubmit={save}>
    <div className="profile-photo-field">
      <div className="profile-photo-preview">{image ? <img src={image} alt={text('Your profile photo', 'Ta photo de profil', 'Sua foto de perfil')} /> : <span className="avatar-default" role="img" aria-label={text('Default avatar', 'Avatar par défaut', 'Avatar padrão')} />}</div>
      <div className="profile-photo-controls">
        <div className="profile-photo-actions">
          <label className="sr-only" htmlFor={photoId}>{text('Profile photo', 'Photo de profil', 'Foto de perfil')}</label>
          <input hidden ref={photoInput} id={photoId} type="file" accept="image/jpeg,image/png,image/webp" aria-describedby={hintId} disabled={saving}
            onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void choosePhoto(file); }} />
          <button ref={photoButton} type="button" className="quiet-button profile-photo-picker" aria-describedby={photoError ? [hintId, photoErrorId].join(' ') : hintId} disabled={saving} onClick={() => photoInput.current?.click()}>
            <Icon name="camera" size={21} />
            {image ? text('Change photo', 'Changer de photo', 'Trocar foto') : text('Choose photo', 'Choisir une photo', 'Escolher foto')}
          </button>
          {(image || preparing) && <button type="button" className="quiet-button profile-photo-remove" disabled={saving}
            aria-label={removeLabel} title={removeLabel} onClick={() => { cancelPhoto(); setImage(null); setAvatar(null); setFeedback(null); photoButton.current?.focus(); }}>
            <Icon name="close" size={15} />
            <span>{removeLabel}</span>
          </button>}
        </div>
        <p id={hintId} className="profile-photo-hint">{preparing ? <strong role="status">{text('Preparing photo…', 'Préparation de la photo…', 'Preparando foto…')}</strong>
          : <>{text('JPG, PNG or WebP', 'JPG, PNG ou WebP', 'JPG, PNG ou WebP')} <span>{text('Max 10 MB', '10 Mo max.', 'Máximo de 10 MB')}</span></>}</p>
      </div>
    </div>
    {photoError && <Notice id={photoErrorId} tone="error">{photoError}</Notice>}
    <div className="profile-display-name">
      <label htmlFor={nameId}>{text('Name', 'Nom', 'Nome')}</label>
      <input id={nameId} ref={nameField} name="name" autoComplete="name" required maxLength={80} value={name} disabled={saving}
        aria-invalid={showNameError} aria-describedby={showNameError ? nameErrorId : undefined}
        onChange={event => { setName(event.target.value); setFeedback(null); }} />
      {showNameError && <p id={nameErrorId} className="profile-name-error" role="alert">
        {text('Enter a name with 1–80 characters.', 'Saisis un nom de 1 à 80 caractères.', 'Digite um nome de 1 a 80 caracteres.')}
      </p>}
    </div>
    <AvatarPicker choice={pending && 'face' in pending ? pending : selectedAvatar}
      disabled={saving} language={language ?? 'en'} onSelect={chooseAvatar} />
    <div className="profile-form-actions">
      <button type="submit" className="primary-button" disabled={saving || preparing || !changed || invalidName}>{saving ? text('Saving…', 'Enregistrement…', 'Salvando…') : text('Save profile', 'Enregistrer le profil', 'Salvar perfil')}</button>
      <button type="button" className="quiet-button" disabled={saving || (!changed && !preparing && !photoError && name === saved.name)} onClick={cancelChanges}>{text('Cancel changes', 'Annuler', 'Cancelar alterações')}</button>
    </div>
    {feedback === 'failed' && <Notice tone="error">{text('We couldn’t confirm the save. Your changes are still here. Try again.', 'Impossible de confirmer l’enregistrement. Tes modifications sont toujours là. Réessaie.', 'Não foi possível confirmar o salvamento. Suas alterações continuam aqui. Tente novamente.')}</Notice>}
    {feedback === 'saved' && <Notice tone="success">{text('Profile saved.', 'Profil enregistré.', 'Perfil salvo.')}</Notice>}
  </form>;
}
