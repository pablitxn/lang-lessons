import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import portraits from '../../src/features/accounts/avatar-hashes.json' with { type: 'json' };
import { validateProfileImage } from './profile';

const names = Object.keys(portraits);

/** Sample a local raster once inside the account creation transaction. */
export async function initialAvatar(pick: (count: number) => number = randomInt): Promise<string> {
  const name = names[pick(names.length)]!;
  const image = await readFile(new URL(`./avatars/${name.toLowerCase()}.png`, import.meta.url));
  const data = 'data:image/png;base64,' + image.toString('base64');
  validateProfileImage(data);
  return data;
}
