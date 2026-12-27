const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

const port = process.argv[2] || '5174';
assert.match(port, /^\d{4,5}$/);
const origin = 'http://127.0.0.1:' + port;

async function explore(browser, width, height, language, theme) {
  const french = language === 'fr';
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: 'reduce' });
  const transport = await installBrowserTransport(context, origin, { enabled: false, settings: {
    schemaVersion: 1, learningLanguage: language, theme, helpEnabled: false, untimedHelp: false, appIcon: 'duo',
    difficulty: { grammar: 1, vocabulary: 1 }, preferredMode: 'sentence', sentenceTense: 'all',
  } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  page.setDefaultTimeout(10000);
  await page.goto(origin, { waitUntil: 'networkidle' });
  const initialUrl = page.url();
  const title = french ? 'Ressources' : 'Resources';
  const trigger = page.getByRole('button', { name: title, exact: true });
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  const button = name => dialog.getByRole('button', { name, exact: true });
  const article = dialog.getByRole('article');
  const index = dialog.getByRole('navigation', { name: french ? 'Sommaire des ressources' : 'Índice de recursos' });
  const search = index.getByRole('searchbox');
  const showIndex = async () => {
    if (!await index.isVisible()) await button(french ? 'Sommaire' : 'Índice').click();
    await index.waitFor();
  };
  const scroll = () => article.evaluate(element => element.scrollTop);
  const checkWidth = async () => {
    const overflow = await dialog.evaluate(element => [element, ...element.querySelectorAll('div, article, nav, input, button, figure, ol, li')]
      .filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1 && node.tagName !== 'INPUT')
      .map(node => [node.className, node.scrollWidth, node.clientWidth]));
    assert.deepEqual(overflow, [], 'Reflow at ' + width + 'px');
  };
  await trigger.click();
  await article.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await article.locator('h2').innerText(), french ? 'Présent' : 'Present simple');
  assert.equal(await article.locator('.resource-scene mark').innerText(), french ? 'dessine' : 'chases');
  assert.equal(await article.locator('.resource-credit').count(), french ? 0 : 1);
  assert.equal(await article.locator('.resource-scene i').first().getAttribute('lang'), language);
  assert.equal(await article.locator('.resource-incorrect del').innerText(), french ? 'dessine' : 'chases');
  assert.equal(await article.locator('.resource-correct ins').innerText(), french ? 'dessinons' : 'chase');
  assert.ok(!(await article.innerText()).includes('*'));
  assert.equal(await article.locator('.resource-scene .resource-quote').getAttribute('lang'), language);
  assert.equal(await article.locator('.resource-translation').first().evaluate(el => el.closest('[lang]').lang), 'es');
  assert.equal(await article.locator('.resource-pager span[lang]').first().getAttribute('lang'), language);
  assert.equal(await article.locator('.resource-examples .resource-example').first().getAttribute('lang'), language);
  await article.locator('img').evaluate(image => image.decode());
  await checkWidth();
  await article.locator('.resource-formula button').first().click();
  await article.locator('mark').waitFor();
  await button(french ? 'Retour' : 'Atrás').click();
  const quiz = article.locator('.resource-quiz');
  const choices = quiz.getByRole('button');
  await choices.nth(french ? 1 : 0).click();
  assert.ok(await quiz.getByRole('status').innerText());
  await quiz.getByRole('status').scrollIntoViewIfNeeded();
  const related = article.locator('.resource-links button').first();
  await related.scrollIntoViewIfNeeded();
  const top = await scroll();
  assert.ok(top > 0);
  await related.click();
  await article.locator('mark').waitFor();
  assert.equal(await scroll(), 0);
  assert.ok(await article.evaluate(el => document.activeElement === el));
  await button(french ? 'Retour' : 'Atrás').click();
  assert.equal(await scroll(), top);
  assert.equal(await quiz.getByRole('button', { pressed: true }).count(), 1);
  await button(french ? 'Avancer' : 'Adelante').click();
  await article.locator('mark').waitFor();
  await button(french ? 'Retour' : 'Atrás').click();
  await showIndex();
  await search.fill('zzzzz');
  await index.getByText(french ? '0 résultat' : '0 resultados').waitFor();
  await search.press('Escape');
  assert.equal(await search.inputValue(), '');
  await search.fill(french ? 'vous etes' : 'bought');
  await search.press('Enter');
  await article.locator('dl').waitFor();
  assert.equal(await article.locator('h2').innerText(), french ? 'être' : 'buy');
  assert.equal(await button(french ? 'Avancer' : 'Adelante').isDisabled(), true);
  assert.equal(await article.locator('dt').count(), 3);
  assert.equal(await article.locator('.resource-ipa[lang="' + language + '-fonipa"]').count(), 3);
  assert.equal(await article.locator('.resource-examples .resource-translation').count(), french ? 6 : 4);
  await article.locator('img').evaluate(image => image.decode());
  await checkWidth();
  await button(french ? 'Retour' : 'Atrás').click();
  assert.equal(await scroll(), top, 'An index visit preserves the previous scroll offset');
  await showIndex();
  await button(french ? 'Effacer la recherche' : 'Borrar búsqueda').click();
  await button(french ? 'Tableau comparatif' : 'Tabla comparativa').click();
  assert.equal(await article.locator('tbody tr').count(), french ? 9 : 13);
  await article.getByRole('button', { name: french ? 'Passé composé' : 'Past perfect', exact: true }).click();
  await article.locator('.resource-time').waitFor();
  await checkWidth();
  await article.locator('.resource-pager button').last().click();
  assert.equal(await article.locator('h2').innerText(), french ? 'Imparfait' : 'Past perfect continuous');
  await article.locator('.resource-contrast .resource-link').click();
  assert.equal(await scroll(), 0);
  const bar = dialog.locator('.resource-bar');
  const initialBar = await bar.boundingBox();
  await article.locator('.resource-incorrect').evaluate(element => element.scrollIntoView());
  assert.deepEqual(await bar.boundingBox(), initialBar, 'Reading an error must keep the toolbar in view');
  assert.ok(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'Only the content panes scroll');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await checkWidth();
  await showIndex();
  await checkWidth();
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate(el => document.activeElement === el));
  await trigger.click();
  await article.waitFor();
  assert.equal(await button(french ? 'Retour' : 'Atrás').isDisabled(), true);
  assert.equal(await quiz.getByRole('button', { pressed: true }).count(), 0);
  await button(french ? 'Fermer les ressources' : 'Close resources').click();
  await dialog.waitFor({ state: 'hidden' });
  // Exercise the actual preference selector and reopen the same modal in the other course.
  await page.getByRole('button', { name: french ? 'Préférences' : 'Preferences', exact: true }).click();
  await page.getByRole('button', { name: french ? 'Apprentissage' : 'Learning', exact: true }).click();
  await page.getByLabel(french ? 'Langue d’apprentissage' : 'Idioma de aprendizaje', { exact: true }).selectOption(french ? 'en' : 'fr');
  await page.getByRole('button', { name: french ? 'Close preferences' : 'Fermer les préférences', exact: true }).click();
  const other = french ? 'Resources' : 'Ressources';
  await page.getByRole('button', { name: other, exact: true }).click();
  const switched = page.getByRole('dialog', { name: other, exact: true });
  await switched.getByRole('article', { name: french ? 'Present simple' : 'Présent', exact: true }).waitFor();
  assert.equal(await switched.locator('.resource-scene .resource-quote').getAttribute('lang'), french ? 'en' : 'fr');
  assert.equal(await switched.getByRole('button', { name: french ? 'Atrás' : 'Retour', exact: true }).isDisabled(), true);
  await page.keyboard.press('Escape');
  await switched.waitFor({ state: 'hidden' });
  assert.equal(page.url(), initialUrl);
  assert.equal(await page.locator('vite-error-overlay').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(transport.externalRequests, []);
  assert.equal(transport.learningCalls.includes('/api/learning/session/enter'), false);
  assert.equal(transport.statusRequests + transport.sessionRequests + (await inspectTransport(page)).mediaCalls, 0);
  await context.close();
  console.log('Resources passed', { width, height, language, theme });
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    await explore(browser, 390, 844, 'en', 'light');
    await explore(browser, 1024, 768, 'fr', 'dark');
    await explore(browser, 320, 640, 'fr', 'light');
    await explore(browser, 844, 390, 'en', 'dark');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
