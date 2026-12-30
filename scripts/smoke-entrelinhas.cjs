const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { installLanguageSessions, settingsSettled } = require('./smoke-french.cjs');

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const folder = 'audio/pt/entrelinhas/';
const files = fs.readdirSync(path.join(__dirname, '../public', folder));

async function screen(page, label) {
  await page.evaluate(() => document.fonts.ready);
  const clipped = await page.evaluate(() => [document.documentElement,
    ...document.querySelectorAll('.oral-launch, .oral-body, .oral-step, .oral-dialog[open], .oral-body button'),
  ].filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1).map(node => node.className || node.tagName));
  assert.deepEqual(clipped, [], label);
  assert.equal(await page.locator('vite-error-overlay').count(), 0);
  if (process.env.EVIDENCE_DIR) {
    fs.mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
    const output = 'oral-' + label + '-' + page.viewportSize().width + '.png';
    await page.screenshot({ path: path.join(process.env.EVIDENCE_DIR, output), animations: 'disabled' });
  }
}

// Feed a local reference into a real browser MediaRecorder. Never open a hardware device.
async function installInput(page) {
  await page.evaluate(async () => {
    const ac = new AudioContext();
    const data = await (await fetch('/audio/pt/entrelinhas/pt-convite-1.mp3')).arrayBuffer();
    const sample = await ac.decodeAudioData(data);
    const test = window.oralTest = { tracks: [], urls: new Set(), played: [] };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (test.urls.has(this.src)) test.played.push(this.src);
      return play.call(this);
    };
    const create = URL.createObjectURL;
    URL.createObjectURL = blob => { const url = create(blob); test.urls.add(url); return url; };
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = url => { test.urls.delete(url); return revoke(url); };
    // Keep the synthetic input on the navigator for the entire test, even if WebKit
    // recreates the native MediaDevices wrapper between recording attempts.
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => {
      if (test.deny) throw new DOMException('Denied', 'NotAllowedError');
      if (test.defer) await new Promise(resolve => { test.grant = resolve; });
      await ac.resume();
      const output = ac.createMediaStreamDestination();
      const source = ac.createBufferSource();
      source.buffer = sample;
      source.connect(output);
      source.start();
      test.tracks.push(...output.stream.getTracks());
      return output.stream;
    } } });
  });
}

async function check(browser, origin, viewport, theme) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const state = await installLanguageSessions(context, origin, { settings: { learningLanguage: 'pt', theme } });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('request', request => { if (request.url().startsWith(origin)) requests.push(new URL(request.url()).pathname); });
  page.setDefaultTimeout(9500);
  try {
    await page.goto(origin + '/#/');
    await settingsSettled(page, 'pt');
    const launch = page.locator('.oral-launch');
    await launch.waitFor();
    assert.equal(await page.title(), 'Prática de português');
    assert.ok(!requests.some(url => url.includes(folder) || url.includes('OralPractice')));
    assert.ok(await launch.evaluate(node => node.getBoundingClientRect().bottom <= document.querySelector('.home-tools').getBoundingClientRect().top));
    await screen(page, 'catalog');
    await launch.click();
    const dialog = page.getByRole('dialog', { name: 'Entrelinhas' });
    const options = dialog.locator('.oral-answers button');
    await dialog.locator('.oral-wave').waitFor();
    assert.equal(await dialog.getByText('Então, eu até queria ir,', { exact: false }).count(), 0);
    assert.equal(await options.count(), 0);
    assert.equal(await dialog.locator('select').evaluate(select => getComputedStyle(select).backgroundRepeat), 'no-repeat');
    await screen(page, 'listen');
    if (viewport.width === 320) {
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await screen(page, 'large-text');
      assert.ok(await button(dialog, 'Fechar Entrelinhas').evaluate(el => el.getBoundingClientRect().right <= innerWidth));
      await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
    }
    if (viewport.width === 390) {
      await button(dialog, 'Ouvir mais devagar').click();
      await button(dialog, 'Ouvir').click();
      await button(dialog, 'Parar').waitFor();
      await button(dialog, 'Ouvir').waitFor();
      assert.ok(await options.first().isEnabled());
      await installInput(page);
    } else await button(dialog, 'Mostrar transcrição').click();
    await options.nth(0).click();
    await dialog.locator('.oral-feedback[data-hit=false] [lang=es]').waitFor();
    assert.equal(await button(dialog, 'Treinar pronúncia').count(), 0);
    await options.nth(1).click();
    await button(dialog, 'Treinar pronúncia').click();
    await button(dialog, 'Trecho 1').click();
    await dialog.locator('.oral-cue', { hasText: 'então' }).waitFor();
    await button(dialog, 'Trecho 2').click();
    await dialog.locator('.oral-wave').waitFor();
    await screen(page, 'shadow');
    const blind = dialog.getByLabel('Imitar sem ler');
    await blind.check();
    assert.equal(await dialog.locator('blockquote, .oral-cue').count(), 0);
    await blind.uncheck();
    if (viewport.width === 390) {
      await button(dialog, 'Eco ×3').click();
      for (let turn = 1; turn <= 3; turn++) {
        await dialog.getByText('Modelo · ' + turn + ' de 3').waitFor();
        await dialog.getByText('Sua vez! Repita · ' + turn + ' de 3').waitFor();
      }
      await button(dialog, 'Eco ×3').waitFor();
      for (const name of ['Gravar minha voz', 'Gravar de novo']) {
        await button(dialog, name).click();
        await button(dialog, 'Parar gravação').waitFor();
        await page.waitForTimeout(1700);
        await button(dialog, 'Parar gravação').click();
        await dialog.locator('.oral-measure', { hasText: 'Tu voz' }).waitFor();
      }
      await button(dialog, 'Ouvir anterior').click();
      await button(dialog, 'Parar anterior').click();
      await screen(page, 'recorded');
      await dialog.locator('.oral-pitch summary').click();
      assert.equal(await dialog.locator('.oral-pitch svg path[stroke-linecap]').count(), 2);
      await dialog.locator('.oral-pitch').scrollIntoViewIfNeeded();
      await screen(page, 'intonation');
      await button(dialog, 'Comparar').click();
      await dialog.getByText('Agora, sua voz…').waitFor();
      await button(dialog, 'Comparar').waitFor();
      await button(dialog, 'Frase inteira').click();
      assert.equal(await page.evaluate(() => window.oralTest.urls.size), 0);
      await button(dialog, 'Dois tons').click();
      await screen(page, 'tone-prompts');
      for (const tone of ['A', 'B']) {
        await button(dialog, 'Gravar tom ' + tone).click();
        await button(dialog, 'Parar gravação').waitFor();
        await page.waitForTimeout(1400);
        await button(dialog, 'Parar gravação').click();
      }
      await dialog.locator('.oral-pitch summary').click();
      assert.equal(await dialog.locator('.oral-pitch svg path[stroke-linecap]').count(), 2);
      await button(dialog, 'Ouvir A e B').click();
      await dialog.getByText('Ouvindo o tom A…').waitFor();
      await dialog.getByText('Ouvindo o tom B…').waitFor();
      await button(dialog, 'Ouvir A e B').waitFor();
      assert.ok(await page.evaluate(() => {
        const [a, b] = Array.from(window.oralTest.urls);
        const [first, second] = window.oralTest.played.slice(-2);
        return a && b && a === first && b === second;
      }));
      await screen(page, 'tone-comparison');
      await button(dialog, 'Desafio em dupla').click();
      await button(dialog, 'Ouvir gravação').click();
      await button(dialog, 'Parar').click();
      assert.equal(await options.count(), 0);
      await button(dialog, 'Ouvir gravação').click();
      await options.nth(1).click();
      assert.ok(await page.evaluate(() => {
        const [a] = Array.from(window.oralTest.urls);
        return window.oralTest.played.slice(-2).every(url => url === a);
      }));
      await dialog.getByText('Vocês ouviram nuances diferentes.').waitFor();
      await screen(page, 'tone-listener');
      await button(dialog, 'Voltar à comparação').click();
      await button(dialog, 'Apagar as duas').click();
      assert.equal(await page.evaluate(() => window.oralTest.urls.size), 0);
      // The preferred encoder can fail even after a positive type probe.
      await page.evaluate(() => {
        const Recorder = window.MediaRecorder;
        window.oralTest.formats = [];
        window.MediaRecorder = class extends Recorder {
          static isTypeSupported() { return true; }
          constructor(stream, options) {
            window.oralTest.formats.push(options?.mimeType ?? 'default');
            if (options?.mimeType) throw new DOMException('Unavailable encoder', 'NotSupportedError');
            super(stream);
          }
        };
        window.oralTest.restoreRecorder = () => { window.MediaRecorder = Recorder; };
      });
      await button(dialog, 'Gravar tom A').click();
      await button(dialog, 'Parar gravação').waitFor();
      assert.deepEqual(await page.evaluate(() => window.oralTest.formats), ['audio/webm;codecs=opus', 'default']);
      await page.evaluate(() => {
        window.oralTest.restoreRecorder();
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
      });
      await button(dialog, 'Gravar tom A').waitFor();
      assert.ok(await page.evaluate(() => window.oralTest.tracks.every(track => track.readyState === 'ended')));
      await button(dialog, 'Voltar').click();
      await page.evaluate(() => { window.oralTest.deny = true; });
      await button(dialog, 'Gravar minha voz').click();
      await dialog.getByRole('alert').waitFor();
      await page.evaluate(() => { window.oralTest.deny = false; window.oralTest.defer = true; });
      await button(dialog, 'Gravar minha voz').click();
      await dialog.getByText(/Aguardando permissão/).waitFor();
    }
    await button(dialog, 'Responder').click();
    if (viewport.width === 390) {
      await page.evaluate(() => { window.oralTest.grant(); window.oralTest.defer = false; });
      await page.waitForFunction(() => window.oralTest.tracks.length === 6 && window.oralTest.tracks.every(track => track.readyState === 'ended'));
    }
    assert.equal(await dialog.locator('.oral-reply').count(), 0);
    await button(dialog, 'Ver uma resposta natural').click();
    await dialog.locator('.oral-wave').waitFor();
    await screen(page, 'reply');
    await button(dialog, 'Rever depois').click();
    await dialog.getByText('Para rever (1)').click();
    assert.equal(await dialog.getByRole('combobox').inputValue(), 'pt-convite');
    await button(dialog, 'Sons parecidos').click();
    await dialog.locator('.oral-pair').waitFor();
    await button(dialog, 'Ouvir').click();
    await button(dialog, 'carro').click();
    await dialog.locator('.oral-feedback[data-hit=false]').waitFor();
    await button(dialog, 'caro').click();
    await button(dialog, 'Praticar os dois sons').click();
    await button(dialog, 'carro').click();
    await dialog.locator('blockquote', { hasText: 'Eu disse carro.' }).waitFor();
    await dialog.locator('.oral-wave').waitFor();
    await screen(page, 'contrast');
    await button(dialog, 'Pratiquei').click();
    assert.equal(await dialog.getByRole('combobox').inputValue(), 'pt-abertura');
    if (viewport.width === 390) {
      await button(dialog, 'Pular para a pronúncia').click();
      await button(dialog, 'Gravar minha voz').click();
      await button(dialog, 'Parar gravação').waitFor();
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    if (viewport.width === 390) {
      await page.waitForFunction(() => window.oralTest.tracks.every(track => track.readyState === 'ended') && !window.oralTest.urls.size);
      const decoded = await page.evaluate(async ({ files, folder }) => {
        const decoder = new OfflineAudioContext(1, 1, 16000);
        const durations = [];
        for (const file of files) {
          const result = await fetch('/' + folder + file);
          if (!result.ok || !result.headers.get('content-type').includes('audio/mpeg')) throw new Error(file);
          const clip = await decoder.decodeAudioData(await result.arrayBuffer());
          if (!clip.getChannelData(0).some(sample => Math.abs(sample) > .05)) throw new Error(file);
          durations.push(clip.duration);
        }
        return durations;
      }, { files, folder });
      assert.equal(decoded.length, 72);
      assert.ok(decoded.every(time => time > .45 && time < 12));
    }
    await page.reload();
    await launch.click();
    await dialog.getByText('Para rever (1)').waitFor();
    await button(dialog, 'Sons parecidos').click();
    await dialog.getByText('1/12 praticados').waitFor();
    if (viewport.width === 1280) {
      // The account fixture seeds Math.random to zero. The first word is the target in every pair.
      const marks = () => page.evaluate(() => localStorage.getItem('lang-lessons.oral.v1:pt-BR:browser-fixture-student'));
      const before = await marks();
      assert.ok(before);
      await button(dialog, 'Teste de ouvido · 12 pares').click();
      for (let i = 0; i < 12; i++) {
        assert.equal(await options.count(), 0);
        await button(dialog, 'Ouvir').click();
        await options.nth(i % 3 === 0 ? 1 : 0).click();
      }
      await dialog.getByText('8 de 12 sons identificados').waitFor();
      assert.equal(await options.count(), 4);
      await screen(page, 'listening-test');
      await options.first().click();
      await dialog.getByText('Alterne os dois sons').waitFor();
      await button(dialog, 'Voltar ao resultado').click();
      await button(dialog, 'Voltar aos pares').click();
      assert.equal(await marks(), before);
    }
    await button(dialog, 'Fechar Entrelinhas').click();
    assert.deepEqual(state.entries, []);
    assert.deepEqual(requests.filter(url => url.startsWith('/api/realtime/')), []);
    assert.deepEqual([...state.transport.externalRequests, ...state.failures, ...errors], []);
    console.log(JSON.stringify({ origin, engine: browser.browserType().name(), viewport, theme, status: 'passed', media: viewport.width === 390 ? '72 local clips; synthetic input; browser recording and cleanup' : 'local playback' }));
  } catch (error) {
    console.error(errors, state.failures, (await page.locator('body').innerText()).slice(-900));
    throw error;
  } finally { await context.close(); }
}

(async () => {
  const browser = process.env.VOICE_BROWSER_ENGINE === 'webkit' ? await webkit.launch({ headless: true })
    : await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    for (const port of process.argv.slice(2).length ? process.argv.slice(2) : ['5174']) {
      assert.match(port, /^\d{4,5}$/);
      for (const [width, height, theme] of [[1280, 900, 'light'], [390, 844, 'light'], [320, 640, 'dark'], [844, 390, 'dark']]) {
        await check(browser, 'http://127.0.0.1:' + port, { width, height }, theme);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
