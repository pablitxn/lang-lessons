import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES, lessonModes, modeHref, resolveMode, resolveLessonRoute } from '../src/app/routes';

test('Situations is the fourth French lesson and has no English entry point', () => {
  assert.deepEqual(lessonModes('fr').map(mode => mode.id), ['verb-image', 'verb-visible', 'sentence', 'situations']);
  assert.equal(lessonModes('en').length, 3);
  assert.equal(resolveLessonRoute('#/situations', 'fr'), 'situations');
  assert.equal(resolveLessonRoute('#/situations', 'en'), null);
});
test('all three shared modes have stable reloadable hash routes', () => {
  assert.equal(MODES.length, 3);
  for (const mode of MODES) assert.equal(resolveMode(modeHref(mode.id)), mode.id);
  assert.equal(resolveMode('#/unknown'), 'verb-image');
  assert.equal(resolveMode('', 'sentence'), 'sentence');
});
test('home and unknown routes never select a lesson or start a call', () => {
  for (const hash of ['', '#/', '#lesson', '#/unknown']) assert.equal(resolveLessonRoute(hash), null);
  for (const mode of MODES) assert.equal(resolveLessonRoute(modeHref(mode.id)), mode.id);
});
