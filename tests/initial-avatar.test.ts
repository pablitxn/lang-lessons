import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { initialAvatar } from '../server/accounts/initial-avatar';
import { validateProfileImage } from '../server/accounts/profile';
import { avatarPath, collections, faces, matchAvatar } from '../src/features/accounts/avatars';

test('every account portrait has a unique, editable local counterpart in the picker', async () => {
  const seen = new Set<string>();
  const images = new Set<string>();
  assert.deepEqual(collections.map(({ name }) => name), ['Micah', 'Big Smile', 'Lorelei']);
  for (let i = 0; i < faces.length; i++) {
    const image = await initialAvatar(count => {
      assert.equal(count, faces.length);
      return i;
    });
    assert.equal(validateProfileImage(image), image);
    const buffer = Buffer.from(image.split(',')[1]!, 'base64');
    assert.deepEqual([buffer.readUInt32BE(16), buffer.readUInt32BE(20)], [256, 256]);
    const choice = await matchAvatar(image, new AbortController().signal);
    assert.ok(choice);
    assert.equal(seen.has(choice.face), false);
    seen.add(choice.face);
    images.add(image);
    const svg = await readFile(new URL('../public' + avatarPath(choice.face), import.meta.url), 'utf8');
    assert.match(svg, /^<svg\b/);
    assert.doesNotMatch(svg, /<(?:image|script|foreignObject)\b/i);
  }
  assert.equal(images.size, 24);
  assert.deepEqual(seen, new Set(faces.map(item => item.face)));
});
