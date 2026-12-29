const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { installLanguageSessions, chooseLanguage, home, storedSnapshot, defaults } = require('./smoke-french.cjs');

const speechPath = '/api/realtime/situation-speech';
const shots = process.env.EVIDENCE_DIR;
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const area = page => page.getByRole('textbox', { name: 'Ta réponse' });
async function screenshot(page, name) {
  if (!shots) return;
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, name + '.png'), animations: 'disabled' });
}
async function reply(page, text) {
  await area(page).fill(text);
  await button(page, 'Envoyer').click();
}
async function scene(page, name) {
  await button(page, /Changer de situation/).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp('^' + name) }).click();
  await button(page, name + ' · Changer de situation').waitFor();
}
async function layout(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.locator('.role-photo').evaluate(image => image.decode());
  const problems = await page.evaluate(() => [document.documentElement,
    ...document.querySelectorAll('.lesson-panel, .role-heading, .role-actions, .role-layout, .role-conversation, .role-row, .role-voice, .role-menu[open]'),
  ].filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.className || element.tagName));
  assert.deepEqual(problems, [], name + ' fits');
  if (/^gare-\d+$/.test(name) && page.viewportSize().height >= 640) {
    const panel = await page.locator('.lesson-panel').boundingBox();
    const send = await button(page, 'Envoyer').boundingBox();
    assert.ok(send.y + send.height <= panel.y + panel.height + 1, name + ' keeps the first reply controls visible');
  }
  assert.equal(await page.locator('.lesson-heading').evaluate(element => element.clientHeight <= 50), true, 'Navigation stays on one line');
  await screenshot(page, name);
}

// The browser encodes and decodes a real synthetic MediaStream. It never uses a microphone.
// The STT callback is a separate, deliberately untrusted test double.
async function installSpeech(context) {
  await context.addInitScript(() => {
    const fixture = window.roleFixture = { dictations: [], tracks: [], played: [], revoked: [], waiting: false };
    window.SpeechRecognition = class {
      start() {
        fixture.dictations.push(this);
        this.result = this.onresult;
        queueMicrotask(() => this.onstart?.());
      }
      stop() { this.onend?.(); }
      abort() { this.aborted = true; }
    };
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = url => { fixture.revoked.push(url); revoke.call(URL, url); };
    const startBuffer = AudioBufferSourceNode.prototype.start;
    fixture.live = 0;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.sampleRate === 24000 && this.buffer.length === 48000) fixture.live++;
      return startBuffer.apply(this, args);
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.addEventListener('playing', () => fixture.played.push(this.src), { once: true });
      return play.call(this);
    };
  });
}
async function run(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const state = await installLanguageSessions(context, origin, { settings: { ...defaults, learningLanguage: 'fr', theme: 'system' } });
  let failSpeech = false;
  const spoken = [];
  await context.route('**' + speechPath, async route => {
    const { sessionId, lineId, ...other } = route.request().postDataJSON();
    assert.deepEqual(other, {});
    assert.equal(state.sessions.get(sessionId)?.mode, 'situations');
    spoken.push(lineId);
    if (failSpeech) return route.fulfill({ status: 503 });
    return route.fulfill({ status: 200, headers: { 'Content-Type': 'audio/pcm;rate=24000', 'X-Voice-Model': 'gpt-live-1.2' },
      body: Buffer.alloc(96000) });
  });
  await installSpeech(context);
  const page = await context.newPage();
  const errors = [], payloads = [], voiceRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) payloads.push(request.postData() ?? '');
    if (url.pathname.startsWith('/api/realtime/')) voiceRequests.push(url.pathname);
  });
  page.setDefaultTimeout(7500);
  try {
    await page.goto(origin + '/#/situations');
    await area(page).waitFor();
    assert.deepEqual(state.entries.map(entry => [entry.language, entry.mode]), [['fr', 'situations']]);
    assert.ok(await button(page, 'Envoyer').isDisabled());
    assert.equal(await page.evaluate(() => window.roleFixture.dictations.length + window.__voiceTransportFixture.mediaCalls), 0);
    for (const [width, height] of [[320, 640], [375, 667], [390, 844], [656, 930], [844, 390], [1024, 768], [1448, 1086], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await layout(page, 'gare-' + width);
    }
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.locator('html[data-theme="dark"]').waitFor();
    await layout(page, 'gare-dark');
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    await button(page, 'Un indice').click();
    assert.equal(await page.locator('.role-hint p').first().getAttribute('lang'), 'es');
    await page.getByText('Voir un exemple').click();
    await button(page, 'Masquer l’indice').click();
    await button(page, 'Écouter').click();
    await page.waitForFunction(() => window.roleFixture.live === 1);
    assert.deepEqual(spoken, ['gare-1']);
    assert.equal(await page.evaluate(() => window.__voiceTransportFixture.mediaCalls), 0);
    await button(page, 'Arrêter').click();
    failSpeech = true;
    await button(page, 'Écouter').click();
    await page.getByText(/La voix en direct est indisponible/).waitFor();
    assert.deepEqual(spoken, ['gare-1', 'gare-1']);
    assert.equal(await page.evaluate(() => window.roleFixture.live), 1);
    failSpeech = false;
    await reply(page, 'Oui, réservez-moi une place.');
    await page.getByText(/pour quelle heure/).waitFor();
    await area(page).fill('À quelle heure arrive le train privé ?');
    await area(page).press('Enter');
    await page.getByText(/Étape 2 sur 3/).waitFor();
    assert.equal(await area(page).evaluate(field => document.activeElement === field), true, 'Enter keeps the keyboard flow');
    const draft = 'Le direct, brouillon privé';
    await area(page).fill(draft);
    await scene(page, 'À la boulangerie');
    assert.equal(await area(page).inputValue(), '');
    await reply(page, 'Une baguette, s’il vous plaît.');
    await page.locator('.role-bubble', { hasText: /combien de croissants/ }).waitFor();
    await scene(page, 'À la gare');
    assert.equal(await area(page).inputValue(), draft);
    await scene(page, 'À la boulangerie');
    await page.locator('.role-bubble', { hasText: /combien de croissants/ }).waitFor();
    await reply(page, 'Vous pouvez répéter ?');
    await page.locator('.role-bubble', { hasText: /combien de croissants/ }).waitFor();
    await reply(page, 'Deux croissant, merci.');
    await reply(page, 'Une brioche, alors.');
    assert.match(await page.locator('.role-bubble').innerText(), /une brioche/);
    await reply(page, 'Par carte.');
    await page.getByText(/Mission accomplie/).waitFor();
    await page.getByText('Dans tes réponses').waitFor();
    await layout(page, 'boulangerie-end');
    await home(page);
    await button(page, 'Mes progrès').click();
    await page.getByText(/Scènes terminées.*1 sur 5/).waitFor();
    await page.getByRole('link', { name: 'Reprendre la leçon' }).click();
    await page.getByText(/Mission accomplie/).waitFor();
    await scene(page, 'À la gare');
    assert.equal(await area(page).inputValue(), draft);
    // Reload immediately after switching. Never wait for the storage callback to mask a lost selection.
    await page.reload();
    await area(page).waitFor();
    assert.equal(await area(page).inputValue(), draft);
    const sessionId = [...state.sessions.keys()][0];
    const committed = await storedSnapshot(page, sessionId, 'situations', draft, 'gare');
    assert.equal(committed.scenes.find(item => item.id === 'boulangerie').answers.length, 3);

    await button(page, 'Parler').click();
    await button(page, 'Dicter').click();
    await page.evaluate(() => window.roleFixture.dictations.at(-1).result({ results: [{ isFinal: true, 0: { transcript: 'dictée annulée' } }] }));
    await button(page, 'Annuler la dictée').click();
    assert.equal(await area(page).inputValue(), draft);
    await area(page).fill('');
    await button(page, 'Parler').click();
    await button(page, 'Dicter').click();
    await page.getByText('Je t’écoute…').waitFor();
    const dictation = 'Je prends le direct, transcription privée';
    await page.evaluate(text => {
      const speech = window.roleFixture.dictations.at(-1);
      if (speech.lang !== 'fr-FR') throw Error('Wrong language');
      speech.result({ results: [{ isFinal: true, 0: { transcript: text } }] });
    }, dictation);
    assert.equal(await area(page).inputValue(), dictation);
    await area(page).fill(dictation + ' corrigée');
    await layout(page, 'dictation-review');
    const before = await storedSnapshot(page, sessionId, 'situations', null);
    assert.doesNotMatch(JSON.stringify(before), /transcription|corrigée/i);
    await button(page, 'Envoyer').click();
    await page.getByText(/Étape 3 sur 3/).waitFor();
    await page.waitForFunction(() => window.roleFixture.live === 1);
    assert.equal(spoken.at(-1), 'gare-3');
    await button(page, 'Parler').click();
    await button(page, 'Dicter').click();
    await button(page, /Changer de situation/).click();
    const thumbnails = page.locator('.role-menu[open] img');
    assert.equal(await thumbnails.count(), 5);
    await thumbnails.evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await layout(page, 'scene-picker');
    await button(page, /^À l’hôtel/).click();
    await page.evaluate(() => {
      const previous = window.roleFixture.dictations.at(-1);
      if (!previous.aborted) throw Error('Old dictation not released');
      previous.result({ results: [{ isFinal: true, 0: { transcript: 'stale dictation' } }] });
    });
    assert.equal(await area(page).inputValue(), '');
    await page.setViewportSize({ width: 320, height: 640 });
    await layout(page, 'hotel-small');
    await page.setViewportSize({ width: 390, height: 844 });
    await button(page, 'Parler').click();
    await button(page, 'Dicter').click();
    await page.evaluate(() => window.roleFixture.dictations.at(-1).onerror({ error: 'network' }));
    await page.getByText(/La dictée est indisponible/).waitFor();
    await page.evaluate(() => {
      const fixture = window.roleFixture;
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => {
        if (fixture.waiting) await new Promise(resolve => fixture.grant = resolve);
        const context = new AudioContext();
        const source = context.createOscillator();
        const stream = context.createMediaStreamDestination();
        source.connect(stream);
        source.start();
        const track = stream.stream.getAudioTracks()[0];
        const stop = track.stop.bind(track);
        track.stop = () => { stop(); source.stop(); void context.close(); };
        fixture.tracks.push(track);
        return stream.stream;
      } });
    });
    // Delay the first encoder start. Use the native recorder and its real start event.
    await page.evaluate(() => {
      const start = MediaRecorder.prototype.start;
      MediaRecorder.prototype.start = function (...args) {
        MediaRecorder.prototype.start = start;
        window.roleFixture.startRecording = () => start.apply(this, args);
      };
    });
    await button(page, 'M’enregistrer').click();
    await page.waitForFunction(() => typeof window.roleFixture.startRecording === 'function');
    assert.equal(await button(page, 'Terminer').count(), 0, 'Finish must wait for the recorder start event');
    await page.evaluate(() => window.roleFixture.startRecording());
    await page.getByText('Enregistrement en cours…').waitFor();
    await layout(page, 'recording');
    await button(page, 'Terminer').click();
    await button(page, 'Me réécouter').click();
    await page.waitForFunction(() => window.roleFixture.played.some(url => url.startsWith('blob:')));
    assert.equal(await page.evaluate(() => window.roleFixture.tracks[0].readyState), 'ended');
    await layout(page, 'recorded-review');
    await button(page, /^Il y a beaucoup de bruit/).click();
    await page.getByText(/Étape 2 sur 3/).waitFor();
    assert.equal(await page.evaluate(() => window.roleFixture.revoked.some(url => url.startsWith('blob:'))), true);
    await reply(page, 'Y a-t-il un supplément ?');
    await reply(page, 'Oui, merci.');
    await page.getByText(/Mission accomplie/).waitFor();
    await button(page, 'Autre scène').click();
    await button(page, /Un café entre amis · Changer/).waitFor();
    await reply(page, 'Salut.');
    await page.getByText('Choisir une formulation pour continuer').click();
    await button(page, /^Ça te dit de prendre un café/).click();
    await reply(page, 'Dimanche après-midi.');
    await reply(page, 'En terrasse !');
    assert.match(await page.locator('.role-bubble').innerText(), /dimanche.*terrasse/);
    await button(page, 'Autre scène').click();
    await button(page, /Au téléphone · Changer/).waitFor();
    await reply(page, 'Je voudrais déplacer mon rendez-vous.');
    await reply(page, 'Vendredi à partir de dix-sept heures.');
    await reply(page, 'Dix-huit heures trente, merci.');
    await page.getByText(/Mission accomplie/).waitFor();
    await button(page, 'Autre scène').click();
    await reply(page, 'Côté couloir, merci !');
    await page.getByText(/Mission accomplie/).waitFor();
    await button(page, 'Rejouer').click();
    await button(page, 'Parler').click();
    await button(page, 'Dicter').click();
    await button(page, 'Préférences').click();
    assert.equal(await page.evaluate(() => window.roleFixture.dictations.at(-1).aborted), true);
    await button(page, 'Fermer les préférences').click();
    await page.evaluate(() => window.roleFixture.waiting = true);
    await button(page, 'Parler').click();
    await button(page, 'M’enregistrer').click();
    await page.getByText('Autorise l’accès au micro…').waitFor();
    await home(page);
    await page.evaluate(() => window.roleFixture.grant());
    await page.waitForFunction(() => window.roleFixture.tracks.length === 2 && window.roleFixture.tracks.every(track => track.readyState === 'ended'));
    await screenshot(page, 'catalog-mobile');
    await button(page, 'Mes progrès').click();
    await page.getByText(/Scènes terminées.*5 sur 5/).waitFor();
    await button(page, 'Fermer le suivi des progrès').click();
    assert.deepEqual(state.progress, []);
    assert.deepEqual(voiceRequests, Array(4).fill(speechPath));
    assert.deepEqual(spoken, ['gare-1', 'gare-1', 'gare-3', 'hotel-2']);
    assert.ok(state.entries.every(entry => entry.language === 'fr' && entry.mode === 'situations'));

    // Switch through a shared lesson, then try the role play in a browser with no voice APIs.
    await page.getByRole('link', { name: 'Commencer la leçon Situations' }).click();
    await area(page).fill('À quelle heure arriverons-nous ?');
    await page.getByRole('link', { name: 'Phrases', exact: true }).click();
    await page.getByRole('textbox', { name: 'Traduction en français' }).waitFor();
    await page.evaluate(() => {
      for (const key of ['SpeechRecognition', 'webkitSpeechRecognition', 'MediaRecorder']) {
        Object.defineProperty(window, key, { configurable: true, value: undefined });
      }
    });
    await page.getByRole('link', { name: 'Situations', exact: true }).click();
    assert.equal(await area(page).inputValue(), 'À quelle heure arriverons-nous ?');
    await button(page, 'Parler').click();
    await page.getByText(/ni dictée ni enregistrement/).waitFor();
    await button(page, 'Répondre par écrit').click();
    await button(page, 'Envoyer').click();
    await page.getByText(/Étape 2 sur 3/).waitFor();
    await home(page);
    const frenchEntries = state.entries.length;
    await chooseLanguage(page, 'en');
    await page.goto(origin + '/#/situations');
    await page.reload();
    await page.locator('.lesson-catalog').waitFor();
    assert.equal(await page.locator('.lesson-card').count(), 3);
    assert.equal(state.entries.length, frenchEntries);
    assert.equal(payloads.some(body => /privé|transcription|brouillon|corrigée|stale dictation|côté couloir/i.test(body)), false);
    assert.deepEqual(state.failures, []);
    assert.deepEqual(state.transport.externalRequests, []);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ origin, status: 'passed', scenes: 5, viewports: 8, mockSpeechRequests: spoken.length,
      evidence: 'Real Chromium, media playback, synthetic MediaStream and IndexedDB. Mock authentication, session server and dictation. No microphone or inference.' }));
  } catch (error) {
    await screenshot(page, 'failure');
    console.error((await page.locator('body').innerText()).slice(0, 700), errors);
    throw error;
  } finally { await context.close(); }
}

module.exports = { installSpeech };
if (require.main === module) (async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    for (const port of process.argv.length > 2 ? process.argv.slice(2) : ['5174']) {
      assert.match(port, /^\d{4,5}$/);
      await run(browser, 'http://127.0.0.1:' + port);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
