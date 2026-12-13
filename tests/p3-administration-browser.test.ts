import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

test('mobile account filters restore focus and role changes preserve the creation draft', {
  skip: process.env.P3_BROWSER !== '1', timeout: 120_000,
}, async t => {
  const { createServer } = await import('vite');
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await createServer({ server: { host: '127.0.0.1', port: 5297, strictPort: true } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const status = page.getByRole('combobox', { name: 'Account status', exact: true });
  const isFocused = (element: HTMLElement) => element === document.activeElement;
  await page.goto('http://127.0.0.1:5297/src/features/accounts/__fixtures__/preview.html?view=admin&role=administrator&scenario=manage');
  await button('New account').click();
  assert.equal(await field('New user email').evaluate(isFocused), true);
  await field('New user email').fill('draft@example.test');
  await field('New user role').selectOption('administrator');

  await status.selectOption('setup');
  await page.getByText('1 of 2 on this page').waitFor();
  assert.equal(await button('Deactivate admin@example.test').count(), 0);
  await field('Find accounts on this page').fill('admin');
  await page.getByText('No matching accounts on this page.').waitFor();
  await button('Clear filters').click();
  assert.equal(await field('Find accounts on this page').evaluate(isFocused), true);
  assert.equal(await status.inputValue(), 'all');

  await field('Role for student@example.test').selectOption('professor');
  await button('Change role for student@example.test').click();
  await button('Confirm change').click();
  await page.getByRole('status').filter({ hasText: 'student@example.test' }).waitFor();
  await button('Deactivate student@example.test').waitFor();
  assert.equal(await field('New user email').inputValue(), 'draft@example.test');
  assert.equal(await field('New user role').inputValue(), 'administrator');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.evaluate(() => (window as any).p3Calls.mutation), 1);
});
