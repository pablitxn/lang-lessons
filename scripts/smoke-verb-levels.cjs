const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { installLanguageSessions, home, chooseLanguage } = require('./smoke-french.cjs');
const { inspectTransport } = require('../tests/helpers/browser-transport.cjs');
const { verbs } = require('../content/fr/verbs.json');

const labels = { learn: 'À apprendre', review: 'À revoir', known: 'Acquis', unrated: 'Non évalués' };
const button = (parent, name) => parent.getByRole('button', { name, exact: true });

const badge = parent => parent.locator('.verb-level-badge select');
async function checkBadge(parent, level) {
  const control = badge(parent);
  await control.locator(`option[value="${level}"]:checked`).waitFor({ state: 'attached' });
  assert.equal(await control.inputValue(), level);
  assert.deepEqual((await control.locator('option').evaluateAll(options => options.map(o => o.value))).sort(),
    ['known', 'learn', 'review', 'unrated']);
}

async function exercise(browser, port, viewport) {
  const origin = `http://127.0.0.1:${port}`;
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  try {
    // Real routes and controls, with a new in-memory student and no voice provider.
    const state = await installLanguageSessions(context, origin, { settings: { learningLanguage: 'fr', theme: viewport.width === 320 ? 'dark' : 'light' } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const progress = page.getByRole('dialog', { name: 'Progrès', exact: true });
    const overview = progress.locator('.verb-overview');
    const group = level => overview.locator('button').filter({ hasText: labels[level] });
    const resources = page.getByRole('dialog', { name: 'Ressources', exact: true });
    const index = resources.locator('.resource-index');
    const filter = index.locator('select');
    const list = index.locator('.resource-list');
    const rows = list.locator('.resource-row:not(.verb-table-link)');
    const article = resources.locator('.resource-page');
    const tableLink = index.locator('.resource-list > button.verb-table-link:last-child');
    const table = resources.locator('.verb-table-view');
    const tableRows = table.locator('tbody tr[data-verb]');
    const tableRow = verb => table.locator(`tbody tr[data-verb="${verb.id}"]`);

    async function layout(screen) {
      await page.evaluate(() => document.fonts.ready);
      const overflowing = await page.locator('html, .verb-overview, .resource-index, .resource-page, .verb-table-view, .verb-level-badge')
        .evaluateAll(elements => elements.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          .map(el => el.className || el.tagName));
      assert.deepEqual(overflowing, [], `${screen} fits at ${viewport.width}px`);
      if (process.env.VERB_SCREENSHOTS) {
        fs.mkdirSync(process.env.VERB_SCREENSHOTS, { recursive: true });
        await page.screenshot({ path: path.join(process.env.VERB_SCREENSHOTS, `levels-${screen}-${viewport.width}-${port}.png`), animations: 'disabled' });
      }
    }

    async function showIndex() {
      await resources.locator('.resource-reader').waitFor();
      if (!await index.isVisible()) await button(resources, 'Sommaire').click();
      await index.waitFor();
    }

    async function closeReader() {
      await button(resources, 'Fermer les ressources').click();
      await resources.waitFor({ state: 'hidden' });
    }

    async function openGroup(level, { learn = 0, review = 0, known = 0 } = {}) {
      await button(page, 'Mes progrès').click();
      const counts = { learn, review, known, unrated: verbs.length - learn - review - known };
      for (const [key, count] of Object.entries(counts)) {
        await group(key).filter({ hasText: new RegExp(`(^|[^0-9])${count}([^0-9]|$)`) }).waitFor();
      }
      assert.equal(await overview.locator('button').count(), 4);
      await progress.locator('.practice-summary').waitFor();
      await layout(`progress-${level}`);
      await group(level).click();
      await progress.waitFor({ state: 'hidden' });
      await showIndex();
      await filter.waitFor();
      assert.equal(await filter.inputValue(), level);
      assert.equal(await rows.count(), counts[level]);
      await layout(`filter-${level}`);
    }

    async function checkArticle(verb, level) {
      await article.getByRole('heading', { name: verb.lemma, exact: true }).waitFor();
      assert.equal(await article.locator('.resource-credit, .resource-scene small').count(), 0);
      assert.doesNotMatch(await article.innerText(), /Pexels|Photo\s*:/iu);
      await checkBadge(article, level);
    }

    async function rate(parent, verb, level) {
      const [response] = await Promise.all([
        page.waitForResponse(r => new URL(r.url()).pathname === '/api/learning/verb-levels' && r.request().method() === 'POST'),
        badge(parent).selectOption(level),
      ]);
      assert.equal(response.status(), 200);
      const saved = await response.json();
      assert.equal(saved.verbId, verb.id);
      assert.equal(saved.level, level === 'unrated' ? null : level);
      await checkBadge(parent, level);
    }

    async function openTable() {
      await tableLink.click();
      await table.waitFor();
      assert.equal(await index.isVisible(), false);
      assert.equal(await article.isVisible(), false);
      assert.deepEqual((await tableRows.evaluateAll(rows => rows.map(row => row.dataset.verb))).sort(),
        verbs.map(verb => verb.id).sort());
    }

    async function filterTable(level, count) {
      await table.locator(`button[data-filter="${level}"]`).click();
      assert.equal(await tableRows.count(), count, `Table filter: ${level}`);
    }

    async function solve(mode) {
      await page.locator(`a[href="#/${mode}"]`).click();
      const lesson = page.locator('.verbs-lesson');
      const id = await lesson.getAttribute('data-verb');
      const current = verbs.find(verb => verb.id === id);
      assert.ok(current, `Expected a French verb, got ${id}`);
      const exerciseId = await lesson.getAttribute('data-exercise');
      const controls = lesson.locator('.verb-level-badge, .verb-level-picker, .verb-level-choices');
      assert.equal(await controls.count(), 0, 'No rating controls in an open exercise');
      const fields = { infinitive: 'Infinitif', present: 'Présent — je (sans le pronom)', participle: 'Participe passé · masculin singulier' };
      for (const [form, name] of Object.entries(fields)) {
        if (form === 'infinitive' && mode === 'verb-visible') continue;
        const field = lesson.getByRole('textbox', { name, exact: true });
        await field.fill(current.forms[form].accepted[0]);
        await field.press('Enter');
      }
      await lesson.locator('.verb-completion').waitFor();
      assert.equal(await lesson.getAttribute('data-exercise'), exerciseId);
      assert.equal(await controls.count(), 0, 'No rating controls after written completion');
      await layout(mode);
      await home(page);
    }

    await page.goto(origin);
    await openGroup('unrated');
    assert.deepEqual((await filter.locator('option').evaluateAll(options => options.map(o => o.value))).sort(),
      ['all', 'known', 'learn', 'review', 'unrated']);
    await filter.selectOption('all');
    const example = verbs.find(verb => verb.id === 'fr-apprendre');
    const second = verbs.find(verb => verb.id === 'fr-choisir');
    await rows.getByText(example.lemma, { exact: true }).click();
    await checkArticle(example, 'unrated');
    await rate(article, example, 'learn');
    await rate(article, example, 'unrated');
    await rate(article, example, 'review');
    await layout('article');
    await page.reload();
    await openGroup('review', { review: 1 });
    await rows.getByText(example.lemma, { exact: true }).click();
    await checkArticle(example, 'review');
    await closeReader();

    await button(page, 'Ressources').click();
    await showIndex();
    await button(index, 'Verbes').click();
    await tableLink.scrollIntoViewIfNeeded();
    assert.equal(await filter.count(), 0, 'The ordinary verb list has no level filter');
    assert.equal(await rows.count(), verbs.length);
    const scrollTop = await list.evaluate(el => el.scrollTop);
    assert.ok(scrollTop > 0);
    await layout('list-end');
    await openTable();
    await layout('table');
    const search = table.getByRole('searchbox');
    await search.fill('reconnaitre');
    assert.equal(await tableRows.first().getAttribute('data-verb'), 'fr-reconnaitre');
    await search.fill('zzz');
    assert.equal(await tableRows.count(), 0);
    await search.press('Escape');
    assert.equal(await tableRows.count(), verbs.length);
    await table.locator('button.verb-table-back').click();
    await index.waitFor();
    assert.equal(await list.evaluate(el => el.scrollTop), scrollTop, 'Returning restores the list position');
    await openTable();
    await checkBadge(tableRow(example), 'review');
    await table.getByRole('searchbox').press('Escape');
    await index.waitFor();
    assert.ok(await tableLink.evaluate(el => document.activeElement === el));
    await openTable();
    await rate(tableRow(second), second, 'learn');
    await filterTable('learn', 1);
    await checkBadge(tableRow(second), 'learn');
    await filterTable('review', 1);
    await checkBadge(tableRow(example), 'review');
    await filterTable('unrated', verbs.length - 2);
    await filterTable('all', verbs.length);
    await rate(tableRow(example), example, 'known');
    await filterTable('known', 1);
    await layout('table-known');
    await tableRow(example).locator('button.verb-table-lemma').click();
    await checkArticle(example, 'known');
    await page.reload();
    await openGroup('known', { learn: 1, known: 1 });
    await rows.getByText(example.lemma, { exact: true }).click();
    await checkArticle(example, 'known');
    await closeReader();
    assert.equal(state.entries.length, 0, 'Rating in Resources never starts a practice session');
    assert.equal(state.progress.length, 0, 'Self-assessment alone grants no lesson credit');
    await solve('verb-visible');
    await solve('verb-image');
    await chooseLanguage(page, 'en');
    await button(page, 'Your progress').click();
    await page.locator('.verb-overview').getByText('0 of 25 rated', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(state.failures, []);
    assert.deepEqual(state.transport.externalRequests, []);
    assert.equal(state.transport.sessionRequests, 0);
    assert.equal((await inspectTransport(page)).mediaCalls, 0);
    console.log(JSON.stringify({ status: 'passed', port, viewport, evidence: 'Chromium with mocked student HTTP',
      checks: ['article badge and clearing', 'reload', 'progress counts', 'filtered resources', 'table filters and edits',
        'list scroll restoration', 'both lessons without rating controls', 'language isolation'] }));
  } finally { await context.close(); }
}

(async () => {
  const ports = process.argv.length > 2 ? process.argv.slice(2) : ['5174'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    for (const port of ports) {
      assert.match(port, /^\d{4,5}$/u);
      for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1024, height: 768 }]) await exercise(browser, port, viewport);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
