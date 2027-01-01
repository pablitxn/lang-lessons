const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

// Actual shipped routes, rendering and IndexedDB; authenticated HTTP is a fixture.
// No physical microphone, paid hint, provider request or production account is used.
const userId = 'browser-fixture-student';
const accountKey = `lang-lessons.account-settings.v1:${userId}`;
const modes = ['verb-image', 'verb-visible', 'sentence'];
const languageLabels = { en: 'English practice', fr: 'Pratique du français', pt: 'Prática de português' };
const defaults = { schemaVersion: 1, learningLanguage: 'en', theme: 'system', helpEnabled: false, untimedHelp: false,
  difficulty: { grammar: 1, vocabulary: 1 }, preferredMode: 'verb-image', sentenceTense: 'all' };
const frenchVerbs = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/fr/verbs.json'), 'utf8')).verbs;
const frenchSentences = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/fr/sentences.json'), 'utf8')).sentences;
const frenchPhotos = JSON.parse(fs.readFileSync(path.join(__dirname, '../content/fr/asset-ledger.json'), 'utf8')).assets;
const frenchTenses = ['fr-present', 'fr-passe-compose', 'fr-imparfait', 'fr-futur-proche', 'fr-futur-simple', 'fr-conditionnel-present', 'fr-passe-recent', 'fr-plus-que-parfait', 'fr-futur-anterieur'];
const loadedScripts = page => page.locator('script[src]').evaluateAll(scripts => scripts.map(script => new URL(script.src).pathname));

async function installLanguageSessions(context, origin, options = {}) {
  const transport = await installBrowserTransport(context, origin, { enabled: options.enabled ?? false, settings: { ...defaults, ...options.settings } });
  const sessions = new Map(); const operations = new Map(); const receipts = new Map();
  const entries = []; const calls = []; const progress = []; const failures = [];
  let current = null; let sequence = 0;
  const snapshot = row => ({ sessionId: row.id, mode: row.mode, language: row.language, status: 'open', revision: row.revision });
  await context.route(/\/api\/learning\/(?:session(?:\/|\?|$)|recovery(?:\?|$)|progress(?:\?|$)|usage\/|instance\/issue|open-sessions)/, async route => {
    try {
      const request = route.request(); const url = new URL(request.url());
      assert.equal(url.origin, origin);
      calls.push(url.pathname);
      const body = request.method() === 'POST' ? request.postDataJSON() : null;
      const sessionId = body?.sessionId ?? body?.segment?.sessionId ?? url.searchParams.get('sessionId');
      const row = sessions.get(sessionId);
      let result;
      if (url.pathname === '/api/learning/session/enter') {
        if (options.entryBarrier) await options.entryBarrier;
        assert.ok(modes.includes(body.mode) || body.mode === 'situations' && ['fr', 'pt'].includes(body.language)); assert.ok(['en', 'fr', 'pt'].includes(body.language));
        entries.push({ ...body });
        const selected = [...sessions.values()].find(value => value.mode === body.mode && value.language === body.language)
          ?? { id: `french-smoke-${body.language}-${body.mode}-${++sequence}`, mode: body.mode, language: body.language, journal: 0, revision: 0, epoch: 0, activeCall: false };
        sessions.set(selected.id, selected); current = selected;
        result = { session: snapshot(selected), callState: selected.activeCall ? 'active' : 'none' };
      } else if (url.pathname === '/api/learning/session/current') result = current ? { session: snapshot(current), callState: current.activeCall ? 'active' : 'none' } : null;
      else if (url.pathname === '/api/learning/open-sessions') result = { items: [...sessions.values()].map(snapshot), nextCursor: null };
      else if (url.pathname === '/api/learning/usage/written') result = { eventId: body.eventId, sequence: body.sequence, intervalId: null, observedAt: new Date().toISOString(), status: 'recorded' };
      else {
        assert.ok(row, `Unknown canonical session at ${url.pathname}`);
        if (url.pathname === '/api/learning/session') result = snapshot(row);
        else if (url.pathname === '/api/learning/session/start-call') {
          assert.equal(options.enabled, true, 'A written-only case cannot allocate a tutor call');
          assert.equal(body.expectedRevision, row.revision); row.revision++; row.epoch++; row.activeCall = true;
          result = { session: snapshot(row), segment: { sessionId, segmentId: `french-segment-${++sequence}`, connectionEpoch: row.epoch } };
        } else if (url.pathname === '/api/learning/session/stop-call') {
          assert.equal(body.expectedRevision, row.revision); row.revision++; row.activeCall = false; result = snapshot(row);
        } else if (url.pathname === '/api/learning/session/reconcile') {
          row.activeCall = false; result = { sessionId, status: 'reconciled' };
        } else if (url.pathname === '/api/learning/usage/client-call') result = { status: 'recorded' };
        else if (url.pathname === '/api/learning/recovery') result = { session: snapshot(row), progress: { sessionId, journalRevision: row.journal }, activeSegments: [], feedback: null };
        else if (url.pathname === '/api/learning/session/history') result = { sessionId, hadConnectedCall: false };
        else if (url.pathname === '/api/learning/usage/open') result = { streamId: `french-stream-${++sequence}` };
        else if (url.pathname === '/api/learning/instance/issue') {
          result = operations.get(body.operationId) ?? { sessionId, exerciseId: `french-instance-${++sequence}`, generation: 0 };
          operations.set(body.operationId, result);
        } else if (url.pathname === '/api/learning/progress') {
          assert.ok(Array.isArray(body));
          const acknowledgments = body.map(event => {
            assert.equal(event.ref.sessionId, sessionId); progress.push({ language: row.language, event });
            const previous = receipts.get(event.eventId);
            if (previous) return { ...previous, status: 'duplicate' };
            const receipt = { eventId: event.eventId, status: 'accepted', committedRevision: ++row.journal };
            receipts.set(event.eventId, receipt); return receipt;
          });
          result = { status: 'committed', acknowledgments, current: { sessionId, journalRevision: row.journal } };
        } else throw new Error(`Written-only smoke attempted ${url.pathname}`);
      }
      await route.fulfill({ status: 200, json: result });
    } catch (error) { failures.push(error.message); console.error(`Session fixture failure: ${error.message}`); await route.fulfill({ status: 500, json: { error: 'Fixture failure' } }); }
  });
  return { transport, entries, calls, sessions, progress, failures };
}

async function storedSnapshot(page, sessionId, mode, expectedDraft, field) {
  const handle = await page.waitForFunction(async ({ sessionId, mode, expectedDraft, field, userId }) => {
    return new Promise(resolve => {
      const request = indexedDB.open('lang-lessons.written-snapshots.v1', 1);
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('snapshots')) { database.close(); resolve(null); return; }
        const tx = database.transaction('snapshots'); const read = tx.objectStore('snapshots').get([userId, sessionId, mode]);
        read.onsuccess = () => {
          const value = read.result;
          const draft = mode === 'situations' ? value?.scenes.find(item => item.id === value.current && item.id === field)?.draft
            : mode === 'sentence' ? value?.draft : value?.drafts[field];
          resolve(value && (expectedDraft === null || draft === expectedDraft) ? value : null);
        };
        tx.oncomplete = tx.onabort = () => database.close();
      };
    });
  }, { sessionId, mode, expectedDraft, field, userId });
  const value = await handle.jsonValue(); await handle.dispose(); return value;
}

function inputFor(page, mode, language) {
  return page.getByRole('textbox', { name: mode === 'sentence'
    ? language === 'fr' ? 'Traduction en français' : 'English translation'
    : language === 'fr' ? 'Présent — je (sans le pronom)' : 'Past', exact: true });
}
async function settingsSettled(page, language) {
  await page.waitForFunction(({ key, language }) => {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value?.settings.learningLanguage === language && value.dirty.length === 0;
  }, { key: accountKey, language });
}
async function checkFrenchLayout(page, screen) {
  const size = page.viewportSize();
  const narrow = { width: 320, height: 640 };
  for (const viewport of size.width === 390 ? [size, narrow] : [size]) {
    const { width } = viewport;
    if (viewport !== size) await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => [document.documentElement,
      ...document.querySelectorAll('.preferences-dialog[open], .preferences-content, .lesson-card-copy'),
    ].filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.className || element.tagName));
    assert.deepEqual(overflow, [], `French ${screen} fits at ${width}px`);
    if (screen === 'catalog') {
      const tools = await page.locator('.home-tools').boundingBox();
      const lastCard = await page.locator('.lesson-card').last().boundingBox();
      assert.ok(tools.y + tools.height <= viewport.height + 1, 'The tools stay in view');
      assert.ok(lastCard.y + lastCard.height <= tools.y + 1, 'The tools leave all lesson cards visible');
    }
    if (process.env.FRENCH_SMOKE_SCREENSHOTS) {
      fs.mkdirSync(process.env.FRENCH_SMOKE_SCREENSHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.FRENCH_SMOKE_SCREENSHOTS, `french-${screen}-${width}.png`), animations: 'disabled' });
    }
  }
  if (size.width === 390) await page.setViewportSize(size);
}
async function chooseLanguage(page, language) {
  await page.getByRole('button', { name: /^(Preferences|Préférences|Preferências)$/u, exact: true }).click();
  await page.getByRole('button', { name: /^(Learning|Apprentissage|Aprendizado)$/u, exact: true }).click();
  await page.getByRole('combobox', { name: /^(Idioma de aprendizaje|Langue d’apprentissage|Idioma de estudo)$/u }).selectOption(language);
  await settingsSettled(page, language);
  await page.getByRole('dialog', { name: { en: 'Preferences', fr: 'Préférences', pt: 'Preferências' }[language], exact: true }).waitFor();
  await page.getByRole('button', { name: { en: 'Close preferences', fr: 'Fermer les préférences', pt: 'Fechar preferências' }[language], exact: true }).click();
  await page.getByText(languageLabels[language], { exact: true }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), language === 'pt' ? 'pt-BR' : language);
  assert.equal(await page.locator('.app-shell').getAttribute('lang'), language === 'pt' ? 'pt-BR' : language);
  assert.equal(await page.title(), languageLabels[language]);
  assert.deepEqual(await page.locator('.home-tools .ll-tool-button > span:last-child').allTextContents(), {
    en: ['Progress', 'Conversations', 'Resources'],
    fr: ['Progrès', 'Conversations', 'Ressources'],
    pt: ['Progresso', 'Conversas', 'Recursos'],
  }[language]);
  if (language === 'fr') {
    await page.getByRole('heading', { name: 'Choisis une leçon', exact: true }).waitFor();
    assert.deepEqual(await page.locator('.lesson-card h2').allTextContents(), ['Images', 'Verbes', 'Phrases', 'Situations']);
    await checkFrenchLayout(page, 'catalog');
  }
}
async function enter(page, origin, mode, language) {
  const response = page.waitForResponse(value => new URL(value.url()).pathname === '/api/learning/session/enter');
  await page.locator(`a[href="#/${mode}"]`).click();
  const { session } = await (await response).json();
  assert.equal(session.language, language); assert.equal(session.mode, mode);
  try {
    await inputFor(page, mode, language).waitFor();
    if (language === 'fr') {
      const title = { 'verb-image': 'Images', 'verb-visible': 'Verbes', sentence: 'Phrases' }[mode];
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
      await page.getByRole('link', { name: 'Toutes les leçons', exact: true }).waitFor();
      await page.getByRole('region', { name: 'Exercice en cours', exact: true }).waitFor();
      if (mode === 'sentence') assert.equal(await page.locator('.ll-spanish').getAttribute('lang'), 'es');
    }
  }
  catch (error) {
    await page.screenshot({ path: `/tmp/lang-lessons-french-failure-${language}-${mode}.png`, fullPage: true });
    throw new Error(`Lesson did not render ${language}/${mode}: ${await page.locator('body').innerText()}`, { cause: error });
  }
  return session;
}
async function home(page) {
  await page.getByRole('link', { name: /^(All lessons|Toutes les leçons|Todas as lições)$/u, exact: true }).click();
  await page.locator('.lesson-catalog').waitFor();
}
function sameSaved(actual, previous) {
  for (const key of ['identity', 'kind', 'verbId', 'sentenceId', 'photoSrc', 'drafts', 'draft']) {
    assert.deepEqual(actual[key], previous[key], `Returning to a language preserves ${key}`);
  }
}
async function validPhoto(page, origin) {
  const image = page.locator('img.verbs-picture'); await image.waitFor();
  const value = await image.evaluate(async element => { await element.decode(); return { width: element.naturalWidth, height: element.naturalHeight, src: element.src, alt: element.alt }; });
  assert.ok(value.width > 0 && value.height > 0); assert.equal(new URL(value.src).origin, origin); assert.ok(value.alt.trim());
  return value;
}
async function verifyQuiet(page, state, errors) {
  assert.deepEqual(state.failures, []); assert.deepEqual(errors, []);
  assert.deepEqual(state.transport.externalRequests, []); assert.equal(state.transport.sessionRequests, 0);
  assert.equal((await inspectTransport(page)).mediaCalls, 0);
  assert.equal(state.calls.some(call => /start-call|confirm-close|\/create$/.test(call)), false);
}

async function frenchContentPractice(page, state, origin) {
  assert.equal(await page.title(), 'Pratique du français');
  await page.getByRole('button', { name: 'Préférences', exact: true }).click();
  for (const name of ['Apparence', 'Sons', 'Voix', 'Profil']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('heading', { name, exact: true }).waitFor();
  }
  await page.getByRole('button', { name: 'Enregistrer le profil', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Crédits', exact: true }).click();
  await page.getByRole('heading', { name: 'Dictionnaire', exact: true }).waitFor();
  const credits = page.locator('.verb-photo-credits');
  await credits.locator('summary').click();
  const photoLinks = new Set(await credits.locator('a').evaluateAll(links => links.map(link => link.href)));
  for (const photo of frenchPhotos) {
    assert.ok(photoLinks.has(photo.source_url) && photoLinks.has(photo.license_url), photo.asset_id);
  }
  await credits.locator('summary').click();
  await page.getByRole('button', { name: 'Apprentissage', exact: true }).click();
  const help = page.getByRole('checkbox', { name: 'Proposer de l’aide et vérifier les autres traductions' });
  assert.equal(await help.isChecked(), false);
  assert.match(await page.locator('#help-note').innerText(), /envoyées au tuteur.*sans vérification/);
  await checkFrenchLayout(page, 'preferences');
  await page.getByRole('button', { name: 'Fermer les préférences', exact: true }).click();
  await page.getByRole('button', { name: 'Appels indisponibles', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Vérifier la disponibilité des appels', exact: true }).waitFor();
  for (const tense of frenchTenses) {
    await page.getByRole('button', { name: 'Préférences', exact: true }).click();
    await page.getByRole('button', { name: 'Apprentissage', exact: true }).click();
    const choices = await page.getByRole('combobox', { name: 'Temps verbaux', exact: true }).locator('option').evaluateAll(options => options.map(option => option.value));
    assert.deepEqual(choices, ['all', ...frenchTenses], 'French settings contain the nine authored French constructions');
    await page.getByRole('combobox', { name: 'Temps verbaux', exact: true }).selectOption(tense);
    await settingsSettled(page, 'fr');
    await page.getByRole('button', { name: 'Fermer les préférences', exact: true }).click();
    await page.getByRole('button', { name: 'Phrase suivante', exact: true }).click();
    const current = [...state.sessions.values()].find(value => value.mode === 'sentence' && value.language === 'fr');
    const saved = await storedSnapshot(page, current.id, 'sentence', '', null);
    const sentence = frenchSentences.find(value => value.id === saved.sentenceId);
    assert.ok(sentence); assert.equal(sentence.alternatives[0].tense, tense);
    const input = inputFor(page, 'sentence', 'fr');
    assert.equal(await input.getAttribute('lang'), 'fr');
    await input.fill(sentence.alternatives[0].text); await input.press('Enter');
    await page.locator('.sentences-written[data-status="matched"]').waitFor();
    const chooser = page.getByRole('combobox', { name: 'Temps du verbe', exact: true });
    await chooser.click();
    assert.equal(await page.getByRole('listbox', { name: 'Choix du temps', exact: true }).getByRole('option').count(), frenchTenses.length);
    await chooser.press('Home');
    for (let step = 0; step < frenchTenses.indexOf(tense); step++) await chooser.press('ArrowDown');
    await chooser.press('Enter');
    assert.equal(await chooser.getAttribute('data-value'), tense);
    await page.getByText('Temps correct.', { exact: true }).waitFor();
    await storedSnapshot(page, current.id, 'sentence', sentence.alternatives[0].text, null);
  }
  await home(page);
  const session = await enter(page, origin, 'verb-image', 'fr');
  const original = await storedSnapshot(page, session.sessionId, 'verb-image', '', 'present');
  const verb = frenchVerbs.find(value => value.id === original.verbId); assert.ok(verb);
  const labels = { infinitive: 'Infinitif', present: 'Présent — je (sans le pronom)', participle: 'Participe passé · masculin singulier' };
  const accented = Object.entries(verb.forms).find(([, guidance]) => /[àâéèêëîïôùûüç]/u.test(guidance.accepted[0]));
  assert.ok(accented, 'The deterministic first French verb exercises significant accents');
  const [accentForm, guidance] = accented;
  const accentedInput = page.getByRole('textbox', { name: labels[accentForm], exact: true });
  await accentedInput.fill(guidance.accepted[0].normalize('NFD').replace(/\p{Mark}/gu, '')); await accentedInput.press('Enter');
  await page.waitForFunction(id => document.getElementById(id)?.getAttribute('aria-invalid') === 'true', await accentedInput.getAttribute('id'));
  for (const form of ['infinitive', 'present', 'participle']) {
    const input = page.getByRole('textbox', { name: labels[form], exact: true });
    assert.equal(await input.getAttribute('lang'), 'fr');
    await input.fill(verb.forms[form].accepted[0]); await input.press('Enter');
  }
  const dictionary = page.getByRole('region', { name: 'Dictionnaire de l’image', exact: true });
  await dictionary.waitFor();
  await dictionary.getByRole('heading', { name: verb.lemma, exact: true }).waitFor();
  assert.ok((await dictionary.locator('.dictionary-definition').allTextContents()).some(text => text.trim()));
  await dictionary.getByText('Conjugaison et remarques', { exact: true }).click();
  assert.match(await dictionary.locator('.verb-conjugation').innerText(), /Auxiliaire du passé composé/);
  assert.equal(await page.getByText('La définition est indisponible.', { exact: true }).count(), 0);
  await dictionary.getByRole('button', { name: 'Image suivante', exact: true }).click();
  await page.waitForFunction(id => document.querySelector('.verbs-lesson')?.getAttribute('data-verb') !== id, verb.id);
  await validPhoto(page, origin);
  await page.getByRole('button', { name: 'Image précédente', exact: true }).click();
  await page.waitForFunction(id => document.querySelector('.verbs-lesson')?.getAttribute('data-verb') === id, verb.id);
  assert.equal(new URL((await validPhoto(page, origin)).src).pathname, original.photoSrc);
  assert.equal(await inputFor(page, 'verb-image', 'fr').inputValue(), verb.forms.present.accepted[0], 'Previous image retains typed practice');
  const sources = [...new Set(frenchPhotos.map(photo => photo.src))];
  const decoded = await page.evaluate(async sources => {
    const results = [];
    for (const src of sources) { const image = new Image(); image.src = src; await image.decode(); results.push({ src, width: image.naturalWidth, height: image.naturalHeight }); }
    return results;
  }, sources);
  assert.ok(decoded.every(image => image.width > 0 && image.height > 0));
  assert.deepEqual(new Set(frenchPhotos.map(photo => photo.content_id)), new Set(frenchVerbs.map(verb => verb.id)));
  return { verbCount: frenchVerbs.length, tenseCount: frenchTenses.length, decodedPhotoCount: decoded.length };
}

async function activeCallLanguageSwitch(browser, origin, port) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const state = await installLanguageSessions(context, origin, { enabled: true });
  const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(origin, { waitUntil: 'networkidle' }); await settingsSettled(page, 'en');
    const session = await enter(page, origin, 'verb-visible', 'en');
    const draft = 'preserve while confirming';
    await inputFor(page, 'verb-visible', 'en').fill(draft);
    await storedSnapshot(page, session.sessionId, 'verb-visible', draft, 'past');
    const connected = page.waitForResponse(response => new URL(response.url()).pathname === '/api/realtime/session');
    await page.getByRole('button', { name: 'Start tutor', exact: true }).click();
    await connected;
    await page.waitForFunction(() => window.__voiceTransportFixture.peers.some(peer => peer.connectionState === 'connected'));
    await page.getByRole('button', { name: 'Stop tutor', exact: true }).waitFor();
    assert.equal(state.transport.sessionRequests, 1);
    async function requestFrench() {
      await page.getByRole('button', { name: 'Preferences', exact: true }).click();
      await page.getByRole('button', { name: 'Learning', exact: true }).click();
      await page.getByRole('combobox', { name: 'Idioma de aprendizaje', exact: true }).selectOption('fr');
      await page.getByRole('dialog', { name: 'End your call and leave?', exact: true }).waitFor();
      assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).settings.learningLanguage, accountKey), 'en', 'Pending confirmation cannot commit the new language');
    }
    await requestFrench();
    await page.getByRole('button', { name: 'Keep practicing', exact: true }).click();
    await inputFor(page, 'verb-visible', 'en').waitFor();
    assert.equal(await inputFor(page, 'verb-visible', 'en').inputValue(), draft);
    assert.equal(state.transport.releaseRequests, 0, 'Cancel preserves the active tutor call');
    await page.getByRole('button', { name: 'Stop tutor', exact: true }).waitFor();
    await requestFrench();
    await page.getByRole('button', { name: 'Leave session', exact: true }).click();
    await settingsSettled(page, 'fr');
    await page.getByRole('button', { name: 'Fermer les préférences', exact: true }).click();
    await page.locator('.lesson-catalog').waitFor();
    assert.equal(state.transport.releaseRequests, 1, 'Confirmation ends exactly the active tutor transport');
    assert.equal(state.calls.filter(call => call === '/api/learning/session/stop-call').length, 1);
    const media = await inspectTransport(page);
    assert.equal(media.mediaCalls, 1); assert.ok(media.tracks.every(track => track.stopped));
    const french = await enter(page, origin, 'verb-visible', 'fr'); assert.notEqual(french.sessionId, session.sessionId);
    await home(page); await chooseLanguage(page, 'en');
    const returned = await enter(page, origin, 'verb-visible', 'en'); assert.equal(returned.sessionId, session.sessionId);
    assert.equal(await inputFor(page, 'verb-visible', 'en').inputValue(), draft);
    assert.deepEqual(state.failures, []); assert.deepEqual(errors, []); assert.deepEqual(state.transport.externalRequests, []);
    console.log(JSON.stringify({ status: 'passed', port, scripts: await loadedScripts(page), evidence: 'actual Chromium with simulated media/WebRTC and authenticated HTTP; no physical microphone/provider',
      checks: ['active-call language change waits for confirmation', 'cancel preserves English draft and call', 'confirm saves draft and closes exactly one transport', 'French session remains separate', 'English draft restores after return'] }));
  } catch (error) {
    await page.screenshot({ path: '/tmp/lang-lessons-french-call-switch-failure.png', fullPage: true });
    throw new Error(`Active-call language switch failed: body=${await page.locator('body').innerText()} fixture=${JSON.stringify(state.failures)} calls=${JSON.stringify(state.calls)} release=${state.transport.releaseRequests}`, { cause: error });
  } finally { await context.close(); }
}

module.exports = { installLanguageSessions, chooseLanguage, home, storedSnapshot, settingsSettled, defaults };

if (require.main === module) (async () => {
  const ports = process.argv.slice(2).length ? process.argv.slice(2) : ['5184'];
  for (const port of ports) assert.match(port, /^\d{4,5}$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true,
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/lang-lessons-french-config', XDG_CACHE_HOME: '/tmp/lang-lessons-french-cache' } });
  try {
    for (const port of ports) {
      const origin = `http://127.0.0.1:${port}`;
      for (const viewport of [{ width: 390, height: 844 }, { width: 1024, height: 768 }]) {
        const context = await browser.newContext({ viewport });
        const state = await installLanguageSessions(context, origin);
        const page = await context.newPage(); const errors = []; const payloads = []; const saved = new Map();
        page.on('pageerror', error => { errors.push(error.message); console.error(`Browser error: ${error.message}`); });
        page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) payloads.push(request.postData() ?? ''); });
        await page.goto(origin, { waitUntil: 'networkidle' }); await settingsSettled(page, 'en');
        for (const language of ['en', 'fr']) {
          if (language === 'fr') await chooseLanguage(page, 'fr');
          for (const mode of modes) {
            const session = await enter(page, origin, mode, language);
            const field = language === 'fr' ? 'present' : 'past';
            const before = await storedSnapshot(page, session.sessionId, mode, '', field);
            assert.equal((before.verbId ?? before.sentenceId).startsWith('fr-'), language === 'fr');
            if (mode === 'verb-image') {
              const photo = await validPhoto(page, origin);
              await page.getByRole('button', { name: language === 'fr' ? 'Agrandir l’image' : 'Expand picture', exact: true }).click();
              await page.getByRole('button', { name: language === 'fr' ? 'Fermer l’image agrandie' : 'Close expanded picture', exact: true }).click();
              assert.equal((await validPhoto(page, origin)).src, photo.src, 'Opening and closing the photograph never rerolls it');
              sameSaved(await storedSnapshot(page, session.sessionId, mode, '', field), before);
            }
            const draft = `private ${language} ${mode} draft ${viewport.width}`;
            await inputFor(page, mode, language).fill(draft);
            const snapshot = await storedSnapshot(page, session.sessionId, mode, draft, field);
            saved.set(`${language}:${mode}`, { session, snapshot, draft, field });
            await home(page);
          }
        }
        assert.equal(state.sessions.size, 6, 'Each language has a separate canonical session for every lesson mode');
        for (const language of ['en', 'fr', 'en']) {
          await chooseLanguage(page, language);
          for (const mode of [...modes].reverse()) {
            const previous = saved.get(`${language}:${mode}`);
            const session = await enter(page, origin, mode, language);
            assert.equal(session.sessionId, previous.session.sessionId);
            assert.equal(await inputFor(page, mode, language).inputValue(), previous.draft);
            sameSaved(await storedSnapshot(page, session.sessionId, mode, previous.draft, previous.field), previous.snapshot);
            if (mode === 'verb-image') await validPhoto(page, origin);
            await home(page);
          }
        }
        // A switch made inside a lesson uses the root save/exit lifecycle.
        const active = await enter(page, origin, 'verb-image', 'en');
        await chooseLanguage(page, 'fr'); await page.locator('.lesson-catalog').waitFor();
        const french = await enter(page, origin, 'verb-image', 'fr');
        assert.notEqual(active.sessionId, french.sessionId);
        const entryCount = state.entries.length;
        await page.reload({ waitUntil: 'networkidle' });
        await inputFor(page, 'verb-image', 'fr').waitFor();
        assert.deepEqual(state.entries.slice(entryCount).map(entry => entry.language), ['fr'], 'Direct French hash reload never enters a transient English session');
        const previous = saved.get('fr:verb-image');
        sameSaved(await storedSnapshot(page, french.sessionId, 'verb-image', previous.draft, previous.field), previous.snapshot);
        await validPhoto(page, origin);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        assert.equal(overflow, false, 'French practice fits the viewport');
        assert.equal(payloads.some(payload => /private (?:en|fr) .+ draft/.test(payload)), false, 'Private typed drafts never enter server requests');
        await verifyQuiet(page, state, errors);
        if (process.env.FRENCH_SMOKE_SCREENSHOTS) {
          fs.mkdirSync(process.env.FRENCH_SMOKE_SCREENSHOTS, { recursive: true });
          await page.screenshot({ path: path.join(process.env.FRENCH_SMOKE_SCREENSHOTS, `french-picture-${viewport.width}-${port}.png`), fullPage: true });
        }
        console.log(JSON.stringify({ status: 'passed', port, viewport, scripts: await loadedScripts(page), evidence: 'actual Chromium routes/IndexedDB; mocked authenticated server; no microphone/provider',
          checks: ['persistent language selector', 'six distinct language/mode sessions', 'repeated English/French round trips', 'unchanged drafts/photos/identity', 'active lesson language switch', 'French direct hash reload without English allocation', 'decoded local photographs', 'no horizontal overflow', 'local-only drafts'] }));
        await context.close();
      }
      // Start with a server-only French preference and empty device storage.
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const state = await installLanguageSessions(context, origin, { settings: { learningLanguage: 'fr' } });
      const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
      const sentenceFiles = [];
      page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (path.endsWith('/sentences.json') || /\/assets\/sentences-(?:en|fr|pt)-.*\.js$/.test(path)) sentenceFiles.push(path);
      });
      await page.goto(`${origin}/#/sentence`, { waitUntil: 'networkidle' });
      try { await inputFor(page, 'sentence', 'fr').waitFor({ timeout: 10000 }); }
      catch (error) {
        await page.screenshot({ path: '/tmp/lang-lessons-french-fresh-hydration-failure.png', fullPage: true });
        throw new Error(`Fresh French preference hydration failed: entries=${JSON.stringify(state.entries)} body=${await page.locator('body').innerText()} errors=${errors.join('; ')}`, { cause: error });
      }
      assert.deepEqual(state.entries.map(entry => entry.language), ['fr'], 'Authoritative French hydration precedes direct lesson entry');
      assert.equal(sentenceFiles.length, 1, 'Only the French sentence collection is requested');
      assert.match(sentenceFiles[0], /\/fr\/sentences\.json$|\/sentences-fr-.*\.js$/);
      const content = await frenchContentPractice(page, state, origin);
      await verifyQuiet(page, state, errors);
      console.log(JSON.stringify({ status: 'passed', port, scripts: await loadedScripts(page), evidence: 'actual Chromium with server-only French preferences; HTTP fixture', ...content,
        checks: ['fresh-device French direct-link hydration', 'nine French tense filters and accepted translations', 'nine-choice keyboard tense picker', 'accent-sensitive spelling', 'French dictionary after written completion', 'previous picture retains photograph and writing', 'every authored French photograph decodes'] }));
      await context.close();
      await activeCallLanguageSwitch(browser, origin, port);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
