import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { SENTENCES } from '../src/content';
import { matchingSentences } from '../src/features/sentences/session';

test('sentence feature browser flow preserves controller stages, alternatives, no spoilers and lifecycle', {
  skip: process.env.SENTENCES_BROWSER !== '1', timeout: 90000,
}, async () => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const port = Number(process.env.SENTENCES_BROWSER_PORT ?? 5196);
  assert.ok(Number.isInteger(port) && port > 1023 && port <= 65535);
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = ''; server.stdout.on('data', chunk => { logs += String(chunk); }); server.stderr.on('data', chunk => { logs += String(chunk); });
  let browser: any;
  try {
    for (let index = 0; index < 100 && !logs.includes('Local:'); index++) {
      assert.equal(server.exitCode, null, logs); await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.match(logs, /Local:/, logs);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true,
      env: { ...process.env, XDG_CONFIG_HOME: '/tmp/lang-lessons-sentences-browser-config', XDG_CACHE_HOME: '/tmp/lang-lessons-sentences-browser-cache' } });
    for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1024, height: 768 }]) {
      const context: any = await browser.newContext({ viewport });
      const page: any = await context.newPage();
      const errors: string[] = []; const external: string[] = [];
      page.on('pageerror', (error: Error) => errors.push(error.message));
      page.on('request', (request: { url(): string }) => { if (!request.url().startsWith(`http://127.0.0.1:${port}/`)) external.push(request.url()); });
      const pool = matchingSentences({ grammar: 2, vocabulary: 1 }, SENTENCES, 'present-perfect');
      const targetIndex = pool.findIndex(sentence => sentence.id === 'sentence-since-2020');
      assert.ok(targetIndex >= 0);
      await page.addInitScript((sample: number) => { Math.random = () => sample; }, (targetIndex + .5) / pool.length);
      await page.goto(`http://127.0.0.1:${port}/src/features/sentences/__fixtures__/preview.html`, { waitUntil: 'networkidle' });
      const lesson = page.locator('.ll-sentences[data-exercise-id]');
      await lesson.waitFor();
      assert.match(await page.locator('.ll-spanish').innerText(), /Vivimos aquí desde 2020/);
      assert.equal(await page.evaluate(() => window.sentenceFixture.voice.listeners.size), 1);
      assert.equal(await page.evaluate(() => window.sentenceFixture.voice.connects), 0);
      const oldId = await lesson.getAttribute('data-exercise-id');
      assert.equal(await lesson.getByRole('region', { name: 'Coach response' }).count(), 0);
      assert.equal(await lesson.getByRole('textbox', { name: 'English translation', exact: true }).count(), 1);
      assert.equal(await lesson.getByRole('region', { name: 'Your progress' }).count(), 0);
      assert.doesNotMatch(await lesson.innerText(), /Mock|simulated/);
      await page.getByRole('button', { name: 'Reference table', exact: true }).click();
      const sheet = page.getByRole('dialog', { name: 'Sentence practice guide', exact: true });
      assert.doesNotMatch(await sheet.innerText(), /present perfect|present simple|have\/has|We have/i);
      await page.getByRole('button', { name: 'Close table', exact: true }).click();
      assert.equal(await lesson.getAttribute('data-exercise-id'), oldId);
      const grammar = lesson.getByRole('region', { name: 'La gramática de esta frase', exact: true });
      const writtenAnswer = lesson.getByRole('textbox', { name: 'English translation', exact: true });
      const writtenSteps = lesson.locator('.practice-progress [data-filled="true"]');
      assert.equal(await writtenSteps.count(), 0);
      assert.equal(await grammar.count(), 0, 'Grammar must not reveal the tense before completion');
      await writtenAnswer.fill("We've been living here since 2020.");
      await writtenAnswer.press('Enter');
      const writtenTense = lesson.getByRole('combobox', { name: 'Verb tense', exact: true });
      await writtenTense.waitFor();
      assert.equal(await writtenSteps.count(), 1);
      assert.equal(await grammar.count(), 0, 'The learner still needs to identify the matched construction');
      await writtenTense.click();
      await page.getByRole('option', { name: 'Present perfect', exact: true }).click();
      assert.equal(await grammar.count(), 0, 'An incorrect tense must not reveal the explanation');
      assert.equal(await writtenSteps.count(), 1, 'An incorrect tense does not complete the written steps');
      await writtenTense.click();
      await page.getByRole('option', { name: 'Present perfect continuous', exact: true }).click();
      await grammar.waitFor();
      assert.equal(await writtenSteps.count(), 2);
      assert.match(await grammar.innerText(), /Present perfect continuous/);
      assert.match(await grammar.innerText(), /have\/has been/i);
      assert.equal(await grammar.getAttribute('lang'), 'es');
      assert.equal(await lesson.getAttribute('data-stage'), 'translation', 'Written explanation must not create oral evidence');
      await writtenAnswer.fill('');
      await grammar.waitFor({ state: 'detached' });
      assert.equal(await writtenSteps.count(), 0, 'Editing the translation clears both written steps');
      await page.getByRole('button', { name: 'Ask voice coach for a hint', exact: true }).click();
      await page.evaluate(() => window.sentenceFixture.voice.hint('The answer is We have lived here since 2020. Use present perfect.'));
      await lesson.locator('.ll-hint').waitFor();
      assert.doesNotMatch(await lesson.innerText(), /The answer is|We have lived|present perfect/i);
      await page.evaluate(() => window.sentenceFixture.voice.transcript("We've been living here since 2020."));
      await page.evaluate(() => window.sentenceFixture.voice.assess());
      await page.waitForFunction(() => document.querySelector('.ll-sentences')?.getAttribute('data-stage') === 'explanation');
      assert.equal(await page.getByRole('button', { name: 'Next exercise', exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Reference table', exact: true }).click();
      assert.match(await sheet.innerText(), /Present perfect continuous/);
      await page.getByRole('button', { name: 'Close table', exact: true }).click();
      await page.evaluate(() => window.sentenceFixture.voice.transcript('unclear auxiliary', true));
      await page.getByText(/The audio was unclear/).waitFor();
      assert.equal(await lesson.getAttribute('data-stage'), 'explanation');
      await page.getByRole('button', { name: 'Your progress', exact: true }).click();
      const progress = page.getByRole('dialog', { name: 'Lesson progress', exact: true });
      await progress.waitFor();
      assert.match(await progress.locator('.ll-progress-count').innerText(), /1 of 4/);
      assert.equal(await progress.getByRole('button', { name: 'Mock Stop session', exact: true }).count(), 1);
      await page.keyboard.press('Escape');
      await progress.waitFor({ state: 'hidden' });
      assert.equal(await lesson.getAttribute('data-exercise-id'), oldId);
      await page.evaluate(() => window.sentenceFixture.voice.transcript('Present perfect continuous, have plus been plus living; residence began in 2020 and continues now.'));
      await page.evaluate(() => window.sentenceFixture.voice.assess());
      const next = page.getByRole('button', { name: 'Next exercise', exact: true });
      await next.waitFor(); assert.equal(await page.getByTestId('completion-count').innerText(), '0');
      await grammar.waitFor();
      assert.match(await grammar.innerText(), /Ejemplo de referencia/, 'Oral completion does not claim an exact authored match');
      await page.evaluate(() => window.sentenceFixture.voice.speech(true)); assert.equal(await next.isDisabled(), true);
      await page.evaluate(() => window.sentenceFixture.voice.speech(false));
      await page.evaluate(() => {
        const voice = window.sentenceFixture.voice;
        voice.emit({ type: 'intent', eventId: voice.id(), sessionId: voice.context.sessionId, intent: 'question' });
      });
      assert.equal(await next.isDisabled(), true);
      await page.evaluate(() => {
        const voice = window.sentenceFixture.voice;
        voice.emit({ type: 'intent', eventId: voice.id(), sessionId: voice.context.sessionId, intent: 'question-resolved' });
      });
      assert.equal(await next.isDisabled(), false);
      await page.getByRole('button', { name: 'Your progress', exact: true }).click();
      assert.equal(await next.isDisabled(), true);
      await page.getByRole('button', { name: 'Close progress', exact: true }).click();
      assert.equal(await next.isDisabled(), false);
      if (viewport.width === 390) await page.screenshot({ path: '/tmp/en-wp06-sentence-feature.png', fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await next.click();
      await page.waitForFunction((id: string) => document.querySelector('.ll-sentences')?.getAttribute('data-exercise-id') !== id, oldId);
      assert.equal(await page.getByTestId('completion-count').innerText(), '1');
      assert.equal(await lesson.getAttribute('data-stage'), 'translation');
      assert.equal(await grammar.count(), 0, 'A new exercise must not retain the previous explanation');
      await page.getByText('Fixture controls', { exact: true }).click();
      await page.getByRole('button', { name: 'Set advanced pair', exact: true }).click();
      await page.getByText('New difficulty settings apply to the next prompt. Your current work is preserved.', { exact: true }).waitFor();
      assert.equal(await lesson.getAttribute('data-stage'), 'translation');
      await page.getByRole('button', { name: 'Unmount lesson', exact: true }).click();
      assert.equal(await page.evaluate(() => window.sentenceFixture.voice.listeners.size), 0);
      assert.equal(await page.evaluate(() => window.sentenceFixture.voice.disconnects), 0);
      await page.getByRole('button', { name: 'Mount lesson', exact: true }).click();
      await lesson.waitFor();
      assert.deepEqual(await page.evaluate(() => window.sentenceFixture.voice.context.mode === 'sentence'
        ? window.sentenceFixture.voice.context.sentence.difficulty : null), { grammar: 3, vocabulary: 3 });
      assert.equal(await page.evaluate(() => window.sentenceFixture.voice.listeners.size), 1);
      await page.getByRole('button', { name: 'Restore initial pair', exact: true }).click();
      await lesson.waitFor(); assert.equal(await page.evaluate(() => window.sentenceFixture.voice.listeners.size), 1);
      assert.deepEqual(errors, []); assert.deepEqual(external, []);
      await context.close();
      console.log(JSON.stringify({ viewport, status: 'passed', source: 'rendered feature with explicitly simulated transport/verdicts' }));
    }
    const realContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const realPage = await realContext.newPage();
    await realPage.goto(`http://127.0.0.1:${port}/src/features/sentences/__fixtures__/preview.html?real=1`, { waitUntil: 'networkidle' });
    assert.equal(await realPage.getByRole('textbox', { name: 'Mock oral response (simulated)' }).count(), 0);
    assert.equal(await realPage.evaluate(() => window.sentenceFixture.voice.connects), 0);
    await realContext.close();
  } finally {
    await browser?.close();
    server.kill('SIGTERM');
    await new Promise<void>(resolve => { if (server.exitCode !== null) resolve(); else server.once('exit', () => resolve()); });
  }
});
