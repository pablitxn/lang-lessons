const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { installLanguageSessions } = require('./smoke-french.cjs');
const { installSpeech } = require('./smoke-situations.cjs');

// Actual shipped UI. Accounts, browser speech, microphone and provider calls are intercepted.
const courses = {
  en: { title: 'English practice', tag: 'en', locale: 'en-US', width: 1100, height: 840 },
  fr: { title: 'Pratique du français', tag: 'fr', locale: 'fr-FR', width: 320, height: 640 },
  pt: { title: 'Prática de português', tag: 'pt-BR', locale: 'pt-BR', width: 390, height: 844 },
};
const activities = [
  ['story', 'listen', 'taboo', 'minute'],
  ['debate', 'register', 'mystery', 'deal'],
  ['dinner', 'podcast', 'subtext', 'twist'],
];
const sample = 'I like making my own plans.';
const launch = '.home-tools .ll-reference:has([data-icon="voice"]) > button.ll-tool-button';
const send = '.cc-actions button[type="submit"]';
const draft = '.cc-current textarea';

async function installDevices(context) {
  await installSpeech(context);
  await context.addInitScript(() => {
    window.played = [];
    class Device extends EventTarget {
      getVoices() {
        return ['en-US', 'fr-FR', 'pt-BR'].flatMap(lang =>
          ['A', 'B', 'C', 'D'].map(name => ({ lang, name, localService: true })));
      }
      speak(utterance) {
        window.played.push([utterance.voice.name, utterance.lang, utterance.text]);
        queueMicrotask(() => { utterance.onstart?.(); utterance.onend?.(); });
      }
      cancel() {}
    }
    Object.defineProperty(window, 'speechSynthesis', { value: new Device() });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  });
}

async function check(browser, origin, language) {
  const { title, tag, locale, width, height } = courses[language];
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: 'light', reducedMotion: 'reduce' });
  const state = await installLanguageSessions(context, origin, { settings: { learningLanguage: language } });
  await installDevices(context);
  const api = [];
  let respond;
  await context.route('**/api/realtime/conversation', async route => {
    const body = route.request().postDataJSON();
    api.push(body);
    await route.fulfill({ json: await respond(body) }).catch(() => {});
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  page.setDefaultTimeout(7500);
  const click = selector => page.locator(selector).click();
  const open = async () => {
    await click(launch);
    await page.locator('.cc-choices').waitFor();
    assert.equal(await page.locator('.cc-root').getAttribute('lang'), tag);
  };
  const level = index => page.locator('.cc-levels button').nth(index).click();
  const choose = id => click('[data-activity=' + id + ']');
  const snapshot = async name => {
    await page.evaluate(() => document.fonts.ready);
    const clipped = await page.evaluate(() => [document.documentElement,
      ...document.querySelectorAll('.home-tools, .ll-sheet[open], .cc-workshop, .ll-sheet-body, .cc-current, .cc-choices, .cc-review'),
    ].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.tagName));
    assert.deepEqual(clipped, [], language + ' ' + name);
    assert.ok(await page.locator('.cc-root select').evaluateAll(elements => elements.every(element => {
      const style = getComputedStyle(element);
      return style.appearance !== 'none' || (style.backgroundImage !== 'none' && style.backgroundRepeat === 'no-repeat');
    })), 'The topic and companion selectors must have a single visible arrow');
    assert.equal(await page.locator('vite-error-overlay').count(), 0);
    if (process.env.EVIDENCE_DIR) {
      fs.mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
      await page.screenshot({ path: path.join(process.env.EVIDENCE_DIR, language + '-' + name + '.png'), animations: 'disabled' });
    }
  };
  try {
    assert.equal((await page.goto(origin)).status(), 200);
    await page.locator('.lesson-card').first().waitFor();
    assert.equal(page.url(), origin + '/#/');
    assert.equal(await page.title(), title);
    assert.equal(await page.locator('.oral-launch').count(), 0);
    await snapshot('home');
    await open();
    assert.equal(await page.locator('.cc-levels button').count(), 3);
    if (width === 320) {
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await snapshot('large-text');
      assert.ok(await page.locator('.ll-sheet[open] h3').evaluate(node => node.clientHeight <= parseFloat(getComputedStyle(node).lineHeight) + 1),
        'The one-word title must not break in the middle');
      const rows = await page.locator('.cc-levels button').evaluateAll(nodes => nodes.map(node => node.offsetTop));
      assert.equal(new Set(rows).size, 3);
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    }
    let count = 0;
    for (const [i, group] of activities.entries()) {
      await level(i);
      assert.equal(await page.locator('.cc-choices button').count(), 4);
      assert.equal(await page.locator('.oral-launch').count(), language === 'pt' ? 1 : 0);
      if (language === 'pt') {
        await click('.oral-launch');
        await page.locator('.oral-body').waitFor();
        assert.equal(await page.locator('dialog[open]').count(), 1);
        assert.equal(await page.innerText('.ll-sheet[open] .ll-sheet-heading h3'), 'Entrelinhas');
        await click('.cc-back');
        assert.equal(await page.locator('.cc-levels button').nth(i).getAttribute('aria-pressed'), 'true');
        assert.ok(await page.locator('.oral-launch').evaluate(el => el === document.activeElement));
      }
      await snapshot('level-' + i);
      for (const id of group) {
        const activityTitle = await page.innerText('[data-activity=' + id + '] strong');
        await choose(id);
        assert.equal(await page.innerText('.ll-sheet[open] .ll-sheet-heading h3'), activityTitle);
        assert.equal(await page.locator('.cc-topic').evaluate(el => el === document.activeElement), false);
        const topics = await page.locator('.cc-topic option').evaluateAll(nodes => nodes.map(el => el.value));
        assert.ok(topics.length >= 2);
        for (const topic of topics) {
          if (await page.locator('.cc-topic').inputValue() !== topic) await page.selectOption('.cc-topic', topic);
          if (id === 'story') {
            await page.waitForFunction(() => {
              const images = document.querySelectorAll('.cc-photos img');
              return images.length === 3 && Array.from(images).every(img => img.naturalWidth && img.alt);
            });
          }
          if (topic === topics[0]) await snapshot(id);
          if (id === 'story' && topic === topics[0]) {
            const first = page.locator('.cc-photos button').first();
            await first.focus();
            await page.keyboard.press('Enter');
            assert.equal(await first.getAttribute('aria-expanded'), 'true');
            assert.equal(await page.locator('.cc-photos button:visible').count(), 1);
            assert.equal(await first.locator('img').evaluate(image => getComputedStyle(image).objectFit), 'contain');
            await snapshot('story-detail');
            await page.keyboard.press('Enter');
            assert.equal(await page.locator('.cc-photos button:visible').count(), 3);
            await first.click();
          }
          if (id === 'listen') {
            assert.equal(await page.locator('.cc-tape p').first().isVisible(), false);
            await page.evaluate(() => { window.played = []; });
            await click('.cc-tape button');
            await page.waitForFunction(() => window.played.length === 4);
            const played = await page.evaluate(() => window.played);
            assert.equal(new Set(played.map(([voice]) => voice)).size, 2);
            assert.ok(played.every(([, lang]) => lang === locale));
            await click('.cc-tape summary');
            assert.equal(await page.locator('.cc-tape p').first().isVisible(), true);
          }
          if (id === 'taboo') {
            await page.fill(draft, await page.locator('.cc-words s').first().innerText());
            assert.ok(await page.isDisabled(send));
            await page.locator('.cc-warning').waitFor();
          }
          if (id === 'minute' && topic === topics[0]) {
            await click('.cc-minute button:first-of-type');
            await page.waitForFunction(() => document.querySelector('.cc-minute strong')?.innerText === '0:59');
            await click('.cc-minute button:first-of-type');
          }
          const steps = Number((await page.innerText('.cc-bar > span')).split('/')[1]);
          assert.ok(steps >= 1);
          for (let turn = 0; turn < steps; turn++) {
            if (id === 'story' && turn === 1) {
              assert.equal(await page.locator('.cc-photos button:visible').count(), 3);
              assert.equal(await page.locator('.cc-photos button').nth(1).getAttribute('aria-current'), 'step');
            }
            await page.fill(draft, sample + ' ' + turn);
            await click(send);
          }
          await page.locator('.cc-review').waitFor();
          assert.equal(await page.locator('.cc-review .cc-exchange').count(), steps);
          if (id === 'register') assert.equal(await page.locator('.cc-model').count(), 4);
          if (topic === 'holidays') {
            await page.selectOption('.cc-memory select', 'James');
            await click('.cc-review .cc-actions:has(small) button:last-of-type');
            await snapshot('review');
          }
          if (topic === 'love' || id === 'story') {
            const turn = id === 'story' ? 0 : 1;
            await page.locator('.cc-exchange button').nth(turn).click();
            assert.equal(await page.inputValue(draft), sample + ' ' + turn);
            assert.ok(await page.locator(draft).evaluate(el => el === document.activeElement));
            assert.equal(await page.innerText('.cc-bar > span'), (turn + 1) + ' / ' + steps);
          }
          if (topic === 'cancel') {
            const original = await page.innerText('.cc-sample p');
            await click('.cc-review .cc-actions .cc-link');
            for (let turn = 0; turn < steps; turn++) { await page.fill(draft, sample); await click(send); }
            assert.notEqual(await page.innerText('.cc-sample p'), original);
          }
          count++;
          if (topic !== topics.at(-1)) {
            await click('.cc-back');
            await choose(id);
          }
        }
        await click('.cc-back');
        assert.ok(await page.locator('[data-activity=' + id + ']').evaluate(el => el === document.activeElement));
      }
    }
    assert.equal(count, 30);
    assert.equal(api.length, 0);
    assert.equal(state.entries.length, 0);
    assert.equal(state.transport.sessionRequests, 0);
    assert.deepEqual(await page.evaluate(() => [window.roleFixture.dictations.length, window.__voiceTransportFixture.mediaCalls]), [0, 0]);
    await page.keyboard.press('Escape');
    await page.locator('.cc-root').waitFor({ state: 'detached' });
    assert.equal(await page.locator(launch).evaluate(el => el === document.activeElement), true);
    await page.reload();
    await open();
    await level(2);
    assert.equal(await page.locator('[data-activity=dinner] small').count(), 1);
    await choose('dinner');
    await page.selectOption('.cc-topic', 'holidays');
    await click('.cc-play-scene');
    await page.waitForFunction(() => window.played.length === 3);
    const cast = await page.evaluate(() => window.played.map(([name]) => name));
    assert.equal(new Set(cast).size, 3);
    assert.equal(await page.evaluate(() => window.roleFixture.dictations.length), 0);
    await click('.cc-current .cc-action');
    await page.waitForFunction(() => window.roleFixture.dictations.length === 1);
    await page.evaluate(text => window.roleFixture.dictations[0].result({ results: [{ isFinal: true, 0: { transcript: text } }] }), sample);
    await page.waitForFunction(() => window.played.length === 4);
    assert.equal(await page.innerText('.cc-bar > span'), '2 / 5');
    assert.equal(api.length, 0);
    await click('.cc-back');
    await choose('podcast');
    assert.equal(await page.locator('.cc-speaker strong').first().innerText(), 'James');
    await click('.cc-current .cc-action');
    await page.waitForFunction(() => window.roleFixture.dictations.length === 2);
    assert.equal(await page.evaluate(() => window.roleFixture.dictations[1].lang), locale);
    await page.evaluate(text => window.roleFixture.dictations[1].result({ results: [{ isFinal: true, 0: { transcript: text } }] }), sample);
    // Wait for React to commit the asynchronous recognition callback.
    await page.waitForFunction(text => document.querySelector('.cc-current textarea')?.value === text, sample);
    assert.equal(await page.inputValue(draft), sample);
    assert.equal(api.length, 0);
    const almostFull = 'a'.repeat(795);
    await page.fill(draft, almostFull);
    await click('.cc-current .cc-action');
    await page.waitForFunction(() => window.roleFixture.dictations.length === 3);
    await page.evaluate(text => window.roleFixture.dictations[2].result({ results: [{ isFinal: true, 0: { transcript: text } }] }), sample);
    await page.locator('.cc-warning').waitFor();
    assert.equal(await page.inputValue(draft), almostFull, 'Reject an overlong dictation without clipping the answer');
    await page.fill(draft, sample);
    await page.check('.cc-mode input');
    let release;
    const stale = new Promise(resolve => { release = resolve; });
    respond = () => stale;
    const sending = page.waitForRequest('**/api/realtime/conversation');
    await click(send); await sending;
    await page.fill(draft, 'A revised answer');
    release({ line: 'Obsolete.' });
    assert.equal(await page.inputValue(draft), 'A revised answer');
    respond = () => ({ grade: 1 });
    await click(send);
    await page.locator('.cc-warning').waitFor();
    assert.equal(await page.inputValue(draft), 'A revised answer');
    respond = () => ({ line: 'A new prompt from the fixture.' });
    await click(send);
    await page.getByText('A new prompt from the fixture.').waitFor();
    assert.equal(api.at(-1).history.length, 1);
    assert.equal(api.at(-1).language, language);
    assert.deepEqual(api.at(-1).callback, { topic: 'holidays', friend: 'James' });
    await click('.cc-current > .cc-link');
    respond = () => ({ grade: 1 });
    await click('.cc-coach button');
    await page.locator('.cc-coach [role=alert]').waitFor();
    assert.equal(await page.locator('.cc-exchange blockquote').first().innerText(), 'A revised answer');
    respond = () => ({ strength: 'Bien', quote: 'revised answer', alternative: 'new response', coaching: 'Una sugerencia', nuance: 'Un matiz' });
    await click('.cc-coach button');
    await page.locator('.cc-feedback').waitFor();
    await click('.cc-back');
    await level(0);
    await choose('minute');
    // Exercise Chrome's real encoder, URL playback and cancellation with a silent synthetic track.
    await page.evaluate(() => {
      const context = new AudioContext();
      const source = context.createConstantSource();
      source.offset.value = 0;
      source.start();
      window.synth = { tracks: [], context };
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
        await context.resume();
        const dest = context.createMediaStreamDestination();
        source.connect(dest);
        window.synth.tracks.push(dest.stream.getAudioTracks()[0]);
        return dest.stream;
      } });
    });
    await click('.cc-minute button:last-of-type');
    await page.waitForFunction(() => document.querySelector('.cc-minute strong')?.innerText === '0:59');
    if (process.env.FULL_MINUTE === '1' && language === 'en') {
      await page.locator('.cc-minute audio').waitFor({ timeout: 67_000 });
      await page.getByText('Time’s up!').waitFor();
      assert.equal(await page.innerText('.cc-minute strong'), '0:00');
    } else await click('.cc-capture .cc-action');
    await page.locator('.cc-minute audio').waitFor();
    const recorded = await page.locator('.cc-minute audio').evaluate(async element => {
      element.muted = true;
      await element.play();
      return element.src;
    });
    await page.waitForFunction(() => document.querySelector('.cc-minute audio')?.currentTime > 0);
    assert.ok(recorded.startsWith('blob:'));
    assert.equal(await page.evaluate(() => window.synth.tracks[0].readyState), 'ended');
    await click(send);
    assert.equal(await page.locator('.cc-review audio').getAttribute('src'), recorded);
    assert.equal(await page.locator('.cc-coach').count(), 0, 'No transcription or upload for a recording');
    await page.locator('.cc-review audio').evaluate(async element => {
      element.muted = true;
      await element.play();
      window.dispatchEvent(new Event('pagehide'));
    });
    assert.equal(await page.locator('.cc-review audio').evaluate(element => element.paused), true);
    await click('.cc-review .cc-actions .cc-link');
    await page.waitForFunction(url => window.roleFixture.revoked.includes(url), recorded);
    await click('.cc-minute button:last-of-type');
    await page.waitForFunction(() => window.synth.tracks.length === 2);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.synth.tracks[1]?.readyState === 'ended');
    await page.evaluate(() => window.synth.context.close());
    const storage = await page.evaluate(() => Object.entries(localStorage).filter(([name]) => name.includes('conversations.v1')));
    assert.equal(storage.length, 1);
    assert.doesNotMatch(JSON.stringify(storage), /my own plans|revised answer|new response/);
    await open();
    await level(2); await choose('twist');
    await click('.cc-current .cc-action');
    await page.waitForFunction(() => window.roleFixture.dictations.length === 4);
    await click('.cc-topic-controls button');
    await page.evaluate(() => window.roleFixture.dictations[3].result({ results: [{ isFinal: true, 0: { transcript: 'Stale dictation' } }] }));
    assert.equal(await page.inputValue(draft), '');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.locator('html[data-theme=dark]').waitFor();
    await snapshot('landscape');
    assert.deepEqual(state.transport.externalRequests, []);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ language, width, height, count, activities: 12, recording: 'MediaRecorder with synthetic input',
      mock: 'account, dictation, speech and provider', errors }));
  } finally { await context.close(); }
}

async function checkPlayback(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const state = await installLanguageSessions(context, origin, { enabled: true, settings: {
    learningLanguage: 'en', oneVoice: true, tutorVoice: 'stone',
  } });
  await installDevices(context);
  const readings = [];
  await context.route('**/api/realtime/read-aloud', async route => {
    readings.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, headers: { 'Content-Type': 'audio/pcm;rate=24000', 'X-Voice-Model': 'gpt-live-1.2',
      'X-Voice-Name': 'stone' }, body: Buffer.alloc(9600) });
  });
  const improvised = 'Your brother went too? Who was the portrait for?';
  let sends = 0;
  await context.route('**/api/realtime/conversation', async route => {
    sends++;
    await route.fulfill({ json: sends === 1 ? { line: improvised, tip: 'Indicá el momento en que llegó.' } : { line: 'No tip.' } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(7500);
  try {
    await page.goto(origin);
    await page.tap(launch);
    await page.tap('[data-activity=listen]');
    assert.equal(readings.length, 0);
    await page.tap('.cc-tape button');
    await page.locator('.cc-tape button[aria-pressed=true]').waitFor();
    await page.locator('.cc-tape button[aria-pressed=false]').waitFor();
    assert.equal(readings.length, 4);
    for (const body of readings) {
      assert.deepEqual(Object.keys(body).sort(), ['lineId', 'speed', 'voice']);
      assert.match(body.lineId, /^[0-9a-f]{64}$/);
      assert.equal(body.voice, 'stone');
      assert.equal(body.speed, 'slow');
    }
    await page.tap('.cc-back');
    await page.tap('[data-activity=story]');
    await page.check('.cc-mode input');
    await page.fill(draft, 'I was waiting for my brother.');
    await page.tap(send);
    await page.getByText('Indicá el momento en que llegó.').waitFor();
    await page.tap('.cc-current .cc-audio');
    await page.waitForFunction(() => window.played.length === 1);
    assert.equal(await page.evaluate(() => window.played[0][2]), improvised);
    assert.equal(readings.length, 4, 'Only authored speech should use the paid reading route');
    await page.fill(draft, 'It was a present.');
    await page.tap(send);
    await page.tap('.cc-warning .cc-link');
    assert.equal(await page.inputValue(draft), 'It was a present.');
    assert.equal(await page.isChecked('.cc-mode input'), false);
    await page.tap(send);
    await page.getByText(/The pencil breaks/).waitFor();
    assert.equal(sends, 2);
    assert.deepEqual(errors, []);
    assert.deepEqual(state.transport.externalRequests, []);
    console.log('Touch playback passed with one configured voice, mocked PCM, device-only improvisation and guided fallback.');
  } finally { await context.close(); }
}

(async () => {
  const port = process.argv[2] || '5174';
  assert.match(port, /^\d{4,5}$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    const origin = 'http://127.0.0.1:' + port;
    const results = await Promise.allSettled([...Object.keys(courses).map(language => check(browser, origin, language)),
      checkPlayback(browser, origin)]);
    for (const result of results) if (result.status === 'rejected') { console.error(result.reason); process.exitCode = 1; }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
