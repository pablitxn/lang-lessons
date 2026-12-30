// Real browser requests to a loopback server. Accounts and provider responses are fixtures.
// Run after npm run build with node scripts/smoke-conversation-origin.cjs webkit (or chromium).
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { installLanguageSessions } = require('./smoke-french.cjs');

async function main() {
  const engine = process.argv[2] || 'chromium';
  assert.ok(['chromium', 'webkit'].includes(engine));
  const { preview } = await import('vite');
  const seen = [];
  const voice = '/api/realtime/read-aloud';
  const conversation = '/api/realtime/conversation';
  const reply = 'What happened on the way home?';
  const app = await preview({
    configFile: false, preview: { host: '127.0.0.1', port: 0, headers: { 'Referrer-Policy': 'no-referrer' } },
    plugins: [{
      name: 'loopback-conversation-replies',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url !== voice && req.url !== conversation) return next();
          req.resume();
          seen.push({ path: req.url, method: req.method, origin: req.headers.origin, referrer: req.headers.referer });
          if (req.url === voice) {
            res.writeHead(200, { 'Content-Type': 'audio/pcm;rate=24000', 'X-Voice-Model': 'gpt-live-1.2', 'X-Voice-Name': 'stone' });
            res.end(Buffer.alloc(9600));
          } else {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ line: reply }));
          }
        });
      },
    }],
  });
  let browser;
  try {
    const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
    browser = engine === 'webkit' ? await webkit.launch() :
      await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium' });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const state = await installLanguageSessions(context, origin, { enabled: true, settings: {
      learningLanguage: 'en', oneVoice: true, tutorVoice: 'stone',
    } });
    // Playwright's fulfilled requests cannot prove what Origin reached the server.
    for (const path of [voice, conversation]) await context.route(origin + path, route => route.continue());
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const home = await page.goto(origin);
    assert.equal(await home.headerValue('referrer-policy'), 'no-referrer');
    await page.getByRole('button', { name: 'Conversations', exact: true }).tap();
    await page.locator('.cc-levels button').nth(2).tap();
    await page.tap('[data-activity=podcast]');
    await page.check('.cc-mode input');
    await page.fill('.cc-current textarea', 'I was walking back from a late shift.');
    await page.tap('.cc-actions button[type=submit]');
    await page.getByText(reply, { exact: true }).waitFor();
    await page.tap('.cc-bar button');
    await page.locator('.cc-levels button').first().tap();
    await page.tap('[data-activity=listen]');
    await page.tap('.cc-tape button');
    await page.locator('.cc-tape button[aria-pressed=true]').waitFor();
    await page.locator('.cc-tape button[aria-pressed=false]').waitFor();
    assert.deepEqual(seen, [conversation, voice, voice, voice, voice].map(path =>
      ({ path, method: 'POST', origin, referrer: undefined })));
    assert.deepEqual(state.transport.externalRequests, []);
    console.log(engine, 'sent the exact Origin without a Referer for improvisation and all four readings.');
  } finally {
    await browser?.close();
    await app.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
