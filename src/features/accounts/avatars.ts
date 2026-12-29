import { decodePhoto, PROFILE_PHOTO_MAX_BYTES } from './profile-photo';
import initialPortraits from './avatar-hashes.json';

export const backgrounds = [
  { color: '#ffb893', en: 'Peach', fr: 'Pêche', pt: 'Pêssego' },
  { color: '#ffe199', en: 'Honey', fr: 'Miel', pt: 'Mel' },
  { color: '#c3e6cb', en: 'Mint', fr: 'Menthe', pt: 'Menta' },
  { color: '#afd9f6', en: 'Sky', fr: 'Bleu ciel', pt: 'Azul-celeste' },
  { color: '#e2c6fa', en: 'Lilac', fr: 'Lilas', pt: 'Lilás' },
  { color: '#f1e4ce', en: 'Sand', fr: 'Sable', pt: 'Areia' },
] as const;
export const collections = [
  { name: 'Micah', faces: ['Alex', 'June', 'Robin', 'Ada', 'Noa', 'Zoe', 'Max', 'Rio'] },
  { name: 'Big Smile', faces: ['Sam', 'Nia', 'Kai', 'Luna', 'Milo', 'Bea', 'Levi', 'Yuki'] },
  { name: 'Lorelei', faces: ['Ren', 'Maya', 'Iris', 'Nico', 'Rae', 'Theo', 'Jin', 'Uma'] },
] as const;
export type AvatarChoice = { face: typeof collections[number]['faces'][number]; color: typeof backgrounds[number]['color'] };
const defaultColors = [0, 2, 1, 4, 2, 3, 1, 0] as const;
export const faces = collections.flatMap(collection => collection.faces.map((face, index) => ({
  face, collection: collection.name, color: backgrounds[defaultColors[index]!].color,
})));
export const defaultAvatar = faces[0]!;
export const avatarPath = (face: AvatarChoice['face']) => `/avatars/${face.toLowerCase()}.svg`;

const size = 256;
function avatarCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This photo could not be prepared. Please try another browser.');
  return context;
}

async function renderAvatar(choice: AvatarChoice, signal: AbortSignal) {
  const face = await decodePhoto(avatarPath(choice.face), signal);
  signal.throwIfAborted();
  const context = avatarCanvas();
  context.fillStyle = choice.color;
  context.fillRect(0, 0, size, size);
  context.drawImage(face, 0, 0, size, size);
  return context;
}

export async function prepareAvatar(choice: AvatarChoice, signal: AbortSignal) {
  const context = await renderAvatar(choice, signal);
  const png = context.canvas.toDataURL('image/png');
  if (!png.startsWith('data:image/png;base64,') || png.length * 0.75 > PROFILE_PHOTO_MAX_BYTES) {
    throw new Error('This photo could not be prepared. Please try another browser.');
  }
  return png;
}

// Match the server's pre-rendered portraits without depending on the browser's
// SVG rasterizer. Older and recolored PNGs still use exact local pixel matching.
export async function matchAvatar(png: string, signal: AbortSignal): Promise<AvatarChoice | null> {
  if (globalThis.crypto?.subtle) {
    const bytes = Uint8Array.from(atob(png.slice('data:image/png;base64,'.length)), char => char.charCodeAt(0));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    signal.throwIfAborted();
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const known = faces.find(({ face }) => initialPortraits[face] === hash);
    if (known) return known;
  }
  const photo = await decodePhoto(png, signal);
  if (photo.naturalWidth !== size || photo.naturalHeight !== size) return null;
  const context = avatarCanvas();
  context.drawImage(photo, 0, 0);
  const saved = context.getImageData(0, 0, size, size).data;
  const corner = new DataView(saved.buffer).getUint32(0) >>> 8;
  const swatch = backgrounds.find(({ color }) => parseInt(color.slice(1), 16) === corner);
  if (!swatch) return null;
  for (const { face } of faces) {
    const choice = { face, color: swatch.color };
    const candidate = await renderAvatar(choice, signal);
    const pixels = candidate.getImageData(0, 0, size, size).data;
    if (pixels.every((value, index) => value === saved[index])) return choice;
  }
  return null;
}
