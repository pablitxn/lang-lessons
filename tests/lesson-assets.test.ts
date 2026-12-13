import assert from 'node:assert/strict';
import test from 'node:test';
import { createLessonLoader, touchPreparation } from '../src/app/lesson-assets';

test('preparing and opening the same lesson share pending assets, isolated by language and mode', async () => {
  const calls: string[] = [];
  const load = createLessonLoader(async (mode, language) => {
    calls.push(`${language}:${mode}`);
    return () => null;
  });
  const pending = load('sentence', 'en');
  assert.equal(load('sentence', 'en'), pending);
  const renderer = await pending;
  assert.equal(await load('sentence', 'en'), renderer);
  await Promise.all([load('sentence', 'fr'), load('verb-visible', 'fr'), load('verb-image', 'fr')]);
  assert.deepEqual(calls, ['en:sentence', 'fr:sentence', 'fr:verb-visible', 'fr:verb-image']);
});

test('a failed download allows another attempt without evicting other lessons', async () => {
  let fails = true;
  const load = createLessonLoader(async mode => {
    if (mode === 'sentence' && fails) throw new Error('Offline');
    return () => null;
  });
  const verbs = load('verb-visible', 'en');
  const first = load('sentence', 'en');
  await assert.rejects(first, /Offline/);
  fails = false;
  assert.equal(typeof await load('sentence', 'en'), 'function');
  assert.equal(load('verb-visible', 'en'), verbs);
});

test('picture entry consumes the prepared opening exactly once and an old failure cannot evict a newer visit', async () => {
  let reject!: (error: Error) => void;
  const reservations: boolean[] = [];
  const load = createLessonLoader(async (_mode, _language, preparePicture) => {
    reservations.push(preparePicture);
    if (reservations.length === 1) await new Promise<never>((_, fail) => { reject = fail; });
    return () => null;
  });
  const first = load('verb-image', 'en');
  assert.equal(load('verb-image', 'en', 'enter'), first);
  const next = load('verb-image', 'en');
  assert.notEqual(next, first);
  reject(new Error('Download interrupted'));
  await assert.rejects(first, /interrupted/);
  assert.equal(load('verb-image', 'en', 'enter'), next);
  assert.equal(load('verb-image', 'en', 'enter'), next);
  await load('verb-image', 'fr', 'enter');
  assert.deepEqual(reservations, [true, false, true]);
});

test('touch preparation respects data saver and leaves the photo ledger out unless pictures are preferred', () => {
  const fast = { effectiveType: '4g', downlink: 10 };
  for (const network of [undefined, {}, { effectiveType: '4g' }, { ...fast, saveData: true },
    { ...fast, downlink: 2 }, { ...fast, effectiveType: '3g' }]) {
    assert.deepEqual(touchPreparation('verb-image', network), []);
  }
  assert.deepEqual(touchPreparation('verb-image', fast), ['verb-image', 'sentence']);
  assert.deepEqual(touchPreparation('verb-visible', fast), ['verb-visible', 'sentence']);
  assert.deepEqual(touchPreparation('sentence', fast), ['sentence', 'verb-visible']);
});
