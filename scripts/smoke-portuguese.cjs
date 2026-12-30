const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { installLanguageSessions, chooseLanguage, home, storedSnapshot, settingsSettled } = require('./smoke-french.cjs');
const { inspectTransport } = require('../tests/helpers/browser-transport.cjs');
const { installSpeech } = require('./smoke-situations.cjs');
const { verbs } = require('../content/pt/verbs.json');
const { sentences } = require('../content/pt/sentences.json');

const tenses = [...new Set(sentences.map(item => item.alternatives[0].tense))];
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const field = (page, name) => page.getByRole('textbox', { name, exact: true });
const forms = { infinitive: 'Infinitivo', present: 'Presente · eu (sem o pronome)', participle: 'Particípio' };

async function checkView(page, screen) {
  await page.evaluate(() => document.fonts.ready);
  const clipped = await page.evaluate(() => [document.documentElement,
    ...document.querySelectorAll('.lesson-card-copy, .preferences-dialog[open], .preferences-content, .verbs-lesson, .sentences-lesson, .role-card, .resource-reader, .ll-field'),
  ].filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1).map(node => node.className || node.tagName));
  if (screen === 'home') {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.locator('.home-tools').waitFor();
    const overflow = await page.locator('.sentence-card-words span').evaluateAll(words => words.some(word => {
      const area = word.closest('.lesson-card-art').getBoundingClientRect();
      const bounds = word.getBoundingClientRect();
      return bounds.left < area.left || bounds.right > area.right;
    }));
    assert.equal(overflow, false, `Cover bubbles must fit at ${page.viewportSize().width}px`);
  }
  assert.deepEqual(clipped, [], `${screen} at ${page.viewportSize().width}px`);
  assert.equal(await page.locator('vite-error-overlay').count(), 0);
  assert.deepEqual(await page.locator('[lang="pt"]').evaluateAll(nodes => nodes.map(node => node.className || node.tagName)), [],
    'Brazilian content must declare pt-BR, including popovers and assistance');
  assert.equal(await page.title(), 'Prática de português');
  if (process.env.EVIDENCE_DIR) {
    fs.mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
    const output = `pt-${screen}-${page.viewportSize().width}.png`;
    await page.screenshot({ path: path.join(process.env.EVIDENCE_DIR, output), animations: 'disabled' });
  }
}

async function enter(page, mode) {
  const started = page.waitForResponse(response => new URL(response.url()).pathname === '/api/learning/session/enter');
  await page.locator(`a[href="#/${mode}"]`).click();
  const { session } = await (await started).json();
  assert.equal(session.mode, mode);
  assert.equal(session.language, 'pt');
  assert.equal(new URL(page.url()).hash, '#/' + mode);
  const input = field(page, mode === 'situations' ? 'Sua resposta' : mode === 'sentence' ? 'Tradução em português' : forms.present);
  await input.waitFor();
  assert.equal(await input.getAttribute('lang'), 'pt-BR');
  await checkView(page, mode);
  return { id: session.sessionId, input };
}

async function practiceVerb(page, mode) {
  const { id, input } = await enter(page, mode);
  const original = await storedSnapshot(page, id, mode, '', 'present');
  const verb = verbs.find(row => row.id === original.verbId);
  assert.ok(verb);
  const picture = mode === 'verb-image';
  const photo = page.locator('img.verbs-picture');
  if (picture) {
    await photo.evaluate(image => image.decode());
    assert.equal(new URL(await photo.evaluate(image => image.src)).pathname, original.photoSrc);
    assert.ok(await photo.getAttribute('alt'));
  }
  await input.fill('rascunho privado');
  await storedSnapshot(page, id, mode, 'rascunho privado', 'present');
  await page.reload();
  await input.waitFor();
  assert.equal(await input.inputValue(), 'rascunho privado');
  await input.press('Enter');
  await page.waitForFunction(id => document.getElementById(id)?.getAttribute('aria-invalid') === 'true', await input.getAttribute('id'));
  for (const form of picture ? ['infinitive', 'present', 'participle'] : ['present', 'participle']) {
    const target = field(page, forms[form]);
    assert.equal(await target.getAttribute('lang'), 'pt-BR');
    await target.fill(verb.forms[form].accepted[0]);
    await target.press('Enter');
  }
  const card = page.locator('.verb-completion');
  await card.getByRole('heading', { name: verb.lemma, exact: true }).waitFor();
  await card.getByText('Conjugação e observações', { exact: true }).click();
  assert.match(await card.locator('.verb-conjugation').innerText(), /Auxiliar dos tempos compostos/);
  assert.ok((await card.locator('.dictionary-definition').first().innerText()).trim());
  await card.locator('.dictionary-heading').scrollIntoViewIfNeeded();
  await checkView(page, mode + '-notes');
  if (picture) {
    await button(card, 'Próxima imagem').click();
    await page.waitForFunction(id => document.querySelector('.verbs-lesson')?.getAttribute('data-verb') !== id, verb.id);
    await button(page, 'Imagem anterior').click();
    await page.waitForFunction(id => document.querySelector('.verbs-lesson')?.getAttribute('data-verb') === id, verb.id);
    assert.equal(new URL(await photo.evaluate(image => image.src)).pathname, original.photoSrc);
    assert.equal(await input.inputValue(), verb.forms.present.accepted[0]);
  } else {
    await button(card, 'Escreva outros exemplos').click();
    const draft = field(card, 'Sua frase com “' + verb.lemma + '”');
    await draft.fill('Eu esta em casa.');
    await draft.press('Control+Enter');
    await card.locator('.writing-result[data-status="needs-revision"]').waitFor();
    assert.match(await card.locator('.writing-correction ins').first().innerText(), /estou/);
  }
  await home(page);
}

async function practiceSentences(page) {
  const { id, input } = await enter(page, 'sentence');
  assert.equal(await page.locator('.ll-spanish').innerText(), 'Estoy en casa.');
  await input.fill('Estoy em casa.');
  await input.press('Enter');
  await page.locator('.sentences-passage', { hasText: 'Estoy' }).waitFor();
  assert.match(await page.locator('.sentences-reason').innerText(), /español/);
  await page.locator('.sentences-reason').evaluate(node => node.scrollIntoView({ block: 'center' }));
  await checkView(page, 'correction');
  await page.locator('.sentences-edit-passage').click();
  await input.pressSequentially('Estou');
  assert.equal(await input.inputValue(), 'Estou em casa.');
  await input.press('Enter');
  await page.locator('.sentences-written[data-status="matched"]').waitFor();
  await button(page, 'Dicionário').click();
  await page.locator('.sentences-glossary-list dd').first().waitFor();
  assert.ok((await page.locator('.sentences-glossary-list dd').allInnerTexts()).every(text => text && !text.includes('Sem tradução')));
  await button(page, 'Fechar dicionário').click();
  assert.equal(tenses.length, 13);
  for (const [index, tense] of tenses.entries()) {
    await button(page, 'Preferências').click();
    await button(page, 'Aprendizado').click();
    const picker = page.getByRole('combobox', { name: 'Tempos e modos verbais', exact: true });
    assert.deepEqual(await picker.locator('option').evaluateAll(options => options.map(row => row.value)), ['all', ...tenses]);
    await picker.selectOption(tense);
    await settingsSettled(page, 'pt');
    await button(page, 'Fechar preferências').click();
    await button(page, 'Próxima frase').click();
    const saved = await storedSnapshot(page, id, 'sentence', '', null);
    const sentence = sentences.find(item => item.id === saved.sentenceId);
    // A prompt can support more than one construction. Grade the actual wording.
    const option = sentence.alternatives.findLast(row => row.tense === tense);
    assert.ok(option, `${sentence.id} needs an answer in ${tense}`);
    const answer = option.text;
    await input.fill(answer);
    await input.press('Enter');
    await page.locator('.sentences-written[data-status="matched"]').waitFor();
    const chooser = page.getByRole('combobox', { name: 'Tempo verbal', exact: true });
    await chooser.click();
    assert.equal(await page.getByRole('listbox', { name: 'Opções de tempo verbal' }).getByRole('option').count(), tenses.length);
    await chooser.press('Home');
    for (let step = 0; step < index; step++) await chooser.press('ArrowDown');
    await chooser.press('Enter');
    assert.equal(await chooser.getAttribute('data-value'), tense);
    await page.getByText('Tempo verbal correto.', { exact: true }).waitFor();
    await storedSnapshot(page, id, 'sentence', answer, null);
  }
  await page.locator('.sentences-explanation').evaluate(node => node.scrollIntoView({ block: 'center' }));
  await checkView(page, 'explanation');
  await home(page);
}

async function practiceSituations(page, spoken) {
  const { id, input } = await enter(page, 'situations');
  await button(page, 'Dica').click();
  assert.equal(await page.locator('.role-hint p').first().getAttribute('lang'), 'es');
  await page.getByText('Ver exemplo').click();
  await button(page, 'Ocultar dica').click();
  await button(page, 'Ouvir').click();
  await page.waitForFunction(() => window.roleFixture.live === 1);
  assert.deepEqual(spoken.map(row => row.lineId), ['pt-gare-1']);
  assert.equal(spoken[0].sessionId, id);
  // Each accepted answer replaces the editor. Wait for the next partner line
  // before typing into the new turn, including follow-up questions.
  const reply = async text => {
    const previous = await page.locator('.role-bubble').innerText();
    await input.fill(text);
    await input.press('Enter');
    await page.waitForFunction(line => {
      const current = document.querySelector('.role-bubble')?.innerText;
      return current && current !== line;
    }, previous);
  };
  await reply('Sim, quero reservar.');
  await page.getByText(/Até que horas/).waitFor();
  await reply('Preciso chegar antes das seis da tarde.');
  await page.getByText('Etapa 2 de 3').waitFor();
  await input.fill('rascunho privado');
  await storedSnapshot(page, id, 'situations', 'rascunho privado', 'gare');
  await page.reload();
  await input.waitFor();
  assert.equal(await input.inputValue(), 'rascunho privado');
  await input.fill('');
  await button(page, 'Falar').click();
  await button(page, 'Ditar').click();
  await page.waitForFunction(() => window.roleFixture.dictations.length > 0);
  const dictation = 'Vou pegar o direto, por favor.';
  await page.evaluate(text => {
    const speech = window.roleFixture.dictations.at(-1);
    if (speech.lang !== 'pt-BR') throw Error('Wrong dictation language');
    speech.result({ results: [{ isFinal: true, 0: { transcript: text } }] });
  }, dictation);
  await page.waitForFunction(text => document.querySelector('#situation-reply')?.value === text, dictation);
  assert.equal(await input.inputValue(), dictation);
  assert.ok(!JSON.stringify(await storedSnapshot(page, id, 'situations', null)).includes(dictation));
  await button(page, 'Enviar').click();
  await page.getByText('Etapa 3 de 3').waitFor();
  await reply('Prefiro o corredor.');
  await page.getByText('Missão cumprida!').waitFor();
  for (const [title, ...replies] of [
    ['Na padaria', 'Um pão francês, por favor.', 'Dois, por favor.', 'O de chocolate.', 'No cartão.'],
    ['No hotel', 'Tem muito barulho no meu quarto.', 'Tem algum custo extra?', 'Sim, pode trazer a chave agora.'],
    ['Um café com uma amiga', 'Que tal a gente tomar um café?', 'Prefiro domingo.', 'Vamos sentar lá fora?'],
    ['Ao telefone', 'Preciso remarcar meu horário de terça.', 'Sexta depois das cinco.', 'Às seis e meia.'],
  ]) {
    await button(page, /Mudar de situação/).click();
    await button(page.getByRole('dialog'), new RegExp('^' + title)).click();
    await page.getByText('Etapa 1 de 3').waitFor();
    for (const text of replies) await reply(text);
    await page.getByText('Missão cumprida!').waitFor();
  }
  await checkView(page, 'conversations');
  await page.reload();
  await page.getByText('Missão cumprida!').waitFor();
  const saved = await storedSnapshot(page, id, 'situations', null);
  assert.deepEqual(saved.scenes.map(row => row.answers.length), [3, 3, 3, 3, 3]);
  await page.getByRole('link', { name: 'Todas as lições', exact: true }).first().click();
  await page.locator('.lesson-catalog').waitFor();
}

async function resources(page) {
  await button(page, 'Recursos').click();
  const dialog = page.getByRole('dialog', { name: 'Recursos', exact: true });
  const article = dialog.getByRole('article');
  await article.getByRole('heading', { name: 'Presente do indicativo', exact: true }).waitFor();
  await article.locator('img').evaluate(image => image.decode());
  assert.equal(await article.locator('.resource-scene mark').innerText(), 'desenha');
  await checkView(page, 'resources');
  const choices = article.locator('.resource-quiz').getByRole('button');
  for (const [index, result] of [[1, 'mistake'], [0, 'correct']]) {
    await choices.nth(index).click();
    assert.equal(await choices.nth(index).getAttribute('data-state'), result);
  }
  const input = dialog.getByRole('searchbox');
  if (!await input.isVisible()) await button(dialog, 'Índice').click();
  await input.fill('voce esta');
  await input.press('Enter');
  await article.getByRole('heading', { name: 'estar', exact: true }).waitFor();
  const examples = article.locator('.resource-examples li');
  assert.equal(await examples.count(), tenses.length);
  assert.deepEqual(await examples.locator('.resource-example').allTextContents(),
    tenses.map(tense => verbs[0].tenseExamples[tense].text));
  const rating = article.locator('.verb-level-badge select');
  assert.equal(await rating.inputValue(), 'unrated');
  await rating.selectOption('review');
  await article.locator('.verb-level-badge[data-level="review"][aria-busy="false"]').waitFor();
  await button(dialog, 'Fechar recursos').click();
  await page.reload();
  await page.locator('.lesson-catalog').waitFor();
  await button(page, 'Recursos').click();
  await article.waitFor();
  if (!await input.isVisible()) await button(dialog, 'Índice').click();
  await input.fill('estar');
  await input.press('Enter');
  await article.locator('.verb-level-badge[data-level="review"]').waitFor();
  await button(dialog, 'Fechar recursos').click();

  await button(page, 'Meu progresso').click();
  const levels = page.locator('.verb-overview');
  await levels.locator('button[data-level="review"] strong', { hasText: /^1$/ }).waitFor();
  assert.equal(await levels.locator('button[data-level="unrated"] strong').innerText(), String(verbs.length - 1));
  await page.locator('.practice-summary').waitFor();
  await checkView(page, 'progress');
  await levels.locator('button[data-level="review"]').click();
  await dialog.waitFor();
  await dialog.locator('.resource-reader').waitFor();
  if (!await input.isVisible()) await button(dialog, 'Índice').click();
  assert.equal(await dialog.locator('.resource-index select').inputValue(), 'review');
  assert.equal(await dialog.locator('.resource-list .resource-row:not(.verb-table-link)').count(), 1);
  await dialog.locator('.verb-table-link').click();
  const table = dialog.locator('.verb-table-view');
  await table.locator('tr[data-verb="pt-estar"]').waitFor();
  assert.equal(await table.locator('tr[data-verb]').count(), verbs.length);
  await table.locator('button[data-filter="review"]').click();
  assert.equal(await table.locator('tr[data-verb]').count(), 1);
  assert.equal(await table.locator('tr[data-verb]').first().getAttribute('data-verb'), 'pt-estar');
  await table.locator('button[data-filter="all"]').click();
  assert.equal(await table.locator('tr[data-verb]').count(), verbs.length);
  await checkView(page, 'verbs');
  await button(dialog, 'Fechar recursos').click();
}

async function checkParallelExercise(browser, origin, item) {
  const { prompt, answer, tense, label, word, meaning, screen } = item;
  const target = sentences.find(entry => entry.spanish === prompt);
  const { difficulty } = target;
  const pool = sentences.filter(entry => entry.difficulty.grammar === difficulty.grammar
    && entry.difficulty.vocabulary === difficulty.vocabulary && entry.alternatives.some(row => row.tense === tense));
  assert.ok(pool.includes(target));
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const state = await installLanguageSessions(context, origin, { settings: {
    learningLanguage: 'pt', difficulty, sentenceTense: tense, theme: 'light',
  } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.setDefaultTimeout(7500);
  try {
    await page.goto(origin + '/#/');
    await page.locator('.lesson-catalog').waitFor();
    await settingsSettled(page, 'pt');
    // Seed only the test random source before entering the real selector.
    await page.evaluate(sample => { Math.random = () => sample; }, (pool.indexOf(target) + 0.5) / pool.length);
    const { id, input } = await enter(page, 'sentence');
    assert.equal(await page.locator('.ll-spanish').innerText(), prompt);
    await input.fill(answer);
    await input.press('Enter');
    await page.locator('.sentences-written[data-status="matched"]').waitFor();
    await button(page, 'Dicionário').click();
    await button(page, 'Ver ficha de “' + word + '”').click();
    const gloss = page.locator('.french-word-context');
    await gloss.locator('p[lang=es]').waitFor();    assert.equal(await gloss.locator('p[lang=es]').innerText(), meaning);
    await gloss.evaluate(node => node.scrollIntoView({ block: 'center' }));
    await checkView(page, screen + '-dictionary');
    await button(page, 'Fechar dicionário').click();
    await page.getByRole('combobox', { name: 'Tempo verbal', exact: true }).click();
    await page.getByRole('option', { name: label, exact: true }).click();
    await page.getByText('Tempo verbal correto.', { exact: true }).waitFor();
    const example = page.locator('.sentences-explanation');
    assert.equal(await example.locator('.sentences-explanation-tense').innerText(), label);
    assert.ok((await example.innerText()).includes(answer));
    await example.evaluate(node => node.scrollIntoView({ block: 'center' }));
    await checkView(page, screen);
    const snapshot = await storedSnapshot(page, id, 'sentence', answer, null);
    assert.equal(snapshot.sentenceId, target.id);
    await page.reload();
    await page.getByText('Tempo verbal correto.', { exact: true }).waitFor();
    assert.equal(await input.inputValue(), answer);
    assert.equal(await example.locator('.sentences-explanation-tense').innerText(), label);
    assert.deepEqual([...state.failures, ...state.transport.externalRequests, ...errors], []);
    console.log(JSON.stringify({ origin, prompt, answer, tense, dictionary: word, restored: true }));
  } catch (error) {
    console.error(page.url(), errors, state.failures, (await page.locator('body').innerText()).slice(-840));
    throw error;
  } finally { await context.close(); }
}

async function checkPortugueseCall(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const state = await installLanguageSessions(context, origin, { enabled: true, settings: { learningLanguage: 'pt', tutorVoice: 'bossa' } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.setDefaultTimeout(7500);
  try {
    await page.goto(origin + '/#/');
    await page.locator('.lesson-catalog').waitFor();
    const { id, input } = await enter(page, 'verb-visible');
    const draft = 'em andamento';
    await input.fill(draft);
    await storedSnapshot(page, id, 'verb-visible', draft, 'present');
    const response = page.waitForResponse(value => new URL(value.url()).pathname === '/api/realtime/session');
    await button(page, 'Chamar o tutor').click();
    const payload = (await response).request().postDataJSON();
    assert.equal(payload.voice, 'bossa');
    assert.equal(payload.segment.sessionId, id);
    assert.deepEqual(payload.lesson, { mode: 'verb-visible', lessonId: 'pt-estar' });
    await button(page, 'Desligar').waitFor();
    await checkView(page, 'tutor');
    for (const proceed of [false, true]) {
      await button(page, 'Preferências').click();
      await button(page, 'Aprendizado').click();
      await page.getByRole('combobox', { name: 'Idioma de estudo' }).selectOption('fr');
      await page.getByRole('dialog', { name: 'Encerrar a chamada e sair da lição?' }).waitFor();
      assert.equal(state.transport.releaseRequests, 0);
      assert.equal(await page.locator('html').getAttribute('lang'), 'pt-BR');
      await button(page, proceed ? 'Sair da lição' : 'Continuar praticando').click();
      if (!proceed) {
        await button(page, 'Desligar').waitFor();
        assert.equal(await input.inputValue(), draft);
        assert.equal(state.transport.releaseRequests, 0);
      }
    }
    await settingsSettled(page, 'fr');
    await button(page, 'Fermer les préférences').click();
    await page.locator('.lesson-catalog').waitFor();
    assert.equal(state.transport.sessionRequests, 1);
    assert.equal(state.transport.releaseRequests, 1);
    assert.equal(state.calls.filter(call => call === '/api/learning/session/stop-call').length, 1);
    const media = await inspectTransport(page);
    assert.equal(media.mediaCalls, 1);
    assert.ok(media.tracks.every(track => track.stopped));
    await page.locator('a[href="#/verb-visible"]').click();
    await field(page, 'Présent — je (sans le pronom)').waitFor();
    assert.equal(await field(page, 'Présent — je (sans le pronom)').inputValue(), '');
    await home(page);
    await chooseLanguage(page, 'pt');
    const returned = await enter(page, 'verb-visible');
    assert.equal(returned.id, id);
    assert.equal(await returned.input.inputValue(), draft);
    assert.deepEqual([...state.failures, ...state.transport.externalRequests, ...errors], []);
    console.log(JSON.stringify({ origin, checks: ['simulated Brazilian tutor', 'cancel language switch', 'release call once', 'recover isolated draft'] }));
  } catch (error) {
    console.error(page.url(), errors, state.failures, (await page.locator('body').innerText()).slice(-750));
    throw error;
  } finally { await context.close(); }
}

async function run(browser, origin, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const state = await installLanguageSessions(context, origin);
  const errors = [], spoken = [], coaching = [], requests = [];
  await installSpeech(context);
  await context.route('**/api/realtime/verb-writing', route => {
    coaching.push(route.request().postDataJSON());
    return route.fulfill({ json: { status: 'needs-revision', correctedSentence: 'Eu estou em casa.',
      explanation: 'Usá la forma de primera persona para hablar de vos.' } });
  });
  await context.route('**/api/realtime/situation-speech', route => {
    spoken.push(route.request().postDataJSON());
    return route.fulfill({ headers: { 'Content-Type': 'audio/pcm;rate=24000', 'X-Voice-Model': 'gpt-live-1.2' },
      body: Buffer.alloc(96000) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => requests.push([new URL(request.url()).pathname, request.postData()]));
  try {
    await page.goto(origin + '/#/');
    await chooseLanguage(page, 'pt');
    assert.deepEqual(await page.locator('.lesson-card h2').allTextContents(), ['Imagens', 'Verbos', 'Frases', 'Situações']);
    const sizes = viewport.width === 390 ? [[320, 640], [844, 390], [390, 844]] : [[viewport.width, viewport.height]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await checkView(page, 'home');
    }
    await practiceVerb(page, 'verb-image');
    await practiceVerb(page, 'verb-visible');
    assert.equal(coaching.length, 1);
    assert.equal(coaching[0].verbId, 'pt-estar');
    await practiceSentences(page);
    await practiceSituations(page, spoken);
    await resources(page);
    assert.deepEqual([...state.sessions.values()].map(item => item.language), ['pt', 'pt', 'pt', 'pt']);
    assert.ok(state.progress.some(({ event }) => event.ref.obligation === 'spelling:present'));
    assert.ok(state.progress.some(({ event }) => event.ref.obligation === 'written:translation'));
    assert.ok(!requests.some(([, body]) => body?.includes('rascunho privado')));
    const collections = requests.map(([path]) => path).filter(path => /\/sentences\.json$|\/assets\/sentences-(?:en|fr|pt)-.*\.js$/.test(path));
    assert.ok(collections.length && collections.every(path => /\/pt\/sentences\.json$|\/sentences-pt-.*\.js$/.test(path)), JSON.stringify(collections));
    await chooseLanguage(page, 'fr');
    await chooseLanguage(page, 'en');
    await chooseLanguage(page, 'pt');
    await page.locator('a[href="#/situations"]').click();
    await page.getByText('Missão cumprida!').waitFor();
    assert.equal(state.sessions.size, 4);
    assert.deepEqual([...state.failures, ...state.transport.externalRequests, ...errors], []);
    console.log(JSON.stringify({ origin, viewport, status: 'passed', evidence: 'Chromium and IndexedDB with fixture account, writing, speech and dictation',
      checks: ['pt-BR selector', 'pictures and history', 'verb forms and coaching', 'local correction and dictionary',
        '13 tense filters and keyboard answers', 'five conversations', 'quiz, search and verb level', 'language round trip'] }));
  } catch (error) {
    console.error(page.url(), errors, state.failures, (await page.locator('body').innerText()).slice(-900));
    throw error;
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    for (const port of process.argv.length > 2 ? process.argv.slice(2) : ['5174']) {
      assert.match(port, /^\d{4,5}$/);
      const origin = 'http://127.0.0.1:' + port;
      await checkPortugueseCall(browser, origin);
      await checkParallelExercise(browser, origin, {
        prompt: 'Yo quisiera un café, por favor.', answer: 'Queria um café, por favor.',
        tense: 'pt-imperfeito', label: 'Pretérito imperfeito', word: 'café', meaning: 'café', screen: 'courtesy',
      });
      await checkParallelExercise(browser, origin, {
        prompt: 'Cuando se inaugure el puente, los técnicos ya habrán verificado la resistencia de los materiales.',
        answer: 'Quando a ponte for inaugurada, os técnicos já terão verificado a resistência dos materiais.',
        tense: 'pt-futuro-composto', label: 'Futuro do presente composto', word: 'for', meaning: 'sea, auxiliar de la voz pasiva', screen: 'bridge',
      });
      for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
        await run(browser, origin, viewport);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
