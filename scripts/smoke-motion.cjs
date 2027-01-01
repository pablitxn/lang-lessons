const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { verbs } = require('../content/pt/verbs.json');
const { installLanguageSessions } = require('./smoke-french.cjs');

async function check(browser, origin, viewport, reducedMotion) {
  const context = await browser.newContext({ viewport, reducedMotion });
  const opening = Promise.withResolvers();
  const state = await installLanguageSessions(context, origin, { settings: { learningLanguage: 'pt' }, entryBarrier: opening.promise });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(7500);
  const moving = reducedMotion === 'no-preference';
  const find = selector => page.locator(selector);
  const started = async (name, count = 1) => {
    if (moving) await page.waitForFunction(([key, n]) => window.starts.filter(item => item === key).length >= n, [name, count]);
  };
  try {
    await page.addInitScript(() => {
      window.starts = [];
      document.addEventListener('animationstart', event => {
        // The loader delays its paint even with motion disabled.
        if (event.animationName === 'loading-reveal' && getComputedStyle(event.target).animationDuration === '0s') return;
        window.starts.push(event.animationName);
        // Interrupt the celebration deterministically, even on a slow runner.
        if (event.animationName === 'confirm-sparks') {
          for (const effect of event.target.getAnimations()) effect.pause();
        }
      });
    });
    await page.goto(origin);
    await find('.lesson-card-verb-visible').waitFor();
    await started('catalog-flight');
    await find('.home-tools .ll-reference:has([data-icon="voice"]) > button.ll-tool-button').click();
    await find('[data-activity="story"]').click();
    const draft = find('.cc-current textarea');
    await draft.fill('Uma tarde de verão.');
    await started('reply-arrives');
    const composer = await draft.elementHandle();
    await draft.press('Control+Enter');
    await find('.cc-history').waitFor();
    await started('reply-arrives', 2);
    assert.ok(await composer.evaluate(el => el.isConnected && document.activeElement === el && !el.value));
    await draft.fill('Outra frase');
    assert.equal(await page.evaluate(() => window.starts.filter(name => name === 'reply-arrives').length), moving ? 2 : 0);
    await page.keyboard.press('Escape');
    await find('.ll-sheet[open]').waitFor({ state: 'detached' });

    // Let the keyboard reach the next mode while the lesson is still loading.
    const nextMode = find('.lesson-heading a[href="#/situations"]');
    try {
      await find('.lesson-card-verb-visible').click();
      await nextMode.focus();
    } finally { opening.resolve(); }
    const id = await find('.verbs-lesson').getAttribute('data-verb');
    await find('.session-exit').waitFor({ state: 'attached' });
    assert.ok(await nextMode.evaluate(el => el === document.activeElement), 'Opening a lesson preserves keyboard navigation');
    const { forms } = verbs.find(verb => verb.id === id);
    const fields = find('.verbs-answers input');
    await page.evaluate(() => document.fonts.ready);
    const headingHeight = () => find('.practice-heading').evaluate(el => el.offsetHeight);
    const initialHeight = await headingHeight();
    await fields.first().fill('zzzz');
    await fields.first().press('Enter');
    await find('.verbs-answers input[aria-invalid=true]').waitFor();
    assert.equal(await find('.practice-seal').count(), 0);
    for (const [index, form] of ['present', 'participle'].entries()) {
      await fields.nth(index).fill(forms[form].accepted[0]);
      await fields.nth(index).press('Enter');
      await find('.ll-field-check').nth(index).waitFor();
      assert.equal(await find('.practice-progress [data-filled=true]').count(), index + 1);
    }
    await find('.practice-seal').waitFor();
    await started('confirm-sparks');
    assert.equal(await headingHeight(), initialHeight, 'Success feedback must not shift the exercise');
    await fields.last().fill('rascunho');
    await find('.practice-seal').waitFor({ state: 'detached' });
    assert.equal(await find('.practice-progress [data-filled=true]').count(), 1);
    await find('a[href="#/situations"]').click();
    await find('.situations').waitFor();
    await started('ll-glide', 2);
    const shift = await find('.lesson-heading [aria-current]').evaluate(el => el.style.getPropertyValue('--mode-offset'));
    if (moving) assert.ok(parseFloat(shift) < 0, 'The highlight must travel from the previous mode');
    else assert.equal(shift, '');
    await page.goBack();
    await find('.verbs-lesson').waitFor();
    assert.equal(await fields.last().inputValue(), 'rascunho');
    assert.equal(await find('.practice-seal').count(), 0);
    if (!moving) assert.deepEqual(await page.evaluate(() => window.starts), []);
    assert.deepEqual([...state.transport.externalRequests, ...state.failures, ...errors], []);
    console.log(JSON.stringify({ origin, engine: browser.browserType().name(), viewport, reducedMotion,
      passed: ['turn focus', 'entry focus', 'interrupted feedback', 'mode switch', 'restored draft'], account: 'fixture' }));
  } finally { await context.close(); }
}

(async () => {
  const browser = process.env.VOICE_BROWSER_ENGINE === 'webkit' ? await webkit.launch()
    : await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium' });
  try {
    for (const port of process.argv.length > 2 ? process.argv.slice(2) : ['5174']) {
      assert.match(port, /^\d{4,5}$/);
      for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 1080, height: 768 }]) {
        for (const motion of ['no-preference', 'reduce']) await check(browser, 'http://127.0.0.1:' + port, viewport, motion);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
