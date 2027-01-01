const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { sentences } = require('../content/en-wp-03/sentences.json');
const { installBrowserTransport, inspectTransport, assessSpeech, readyLiveCall, endLiveCall } = require('../tests/helpers/browser-transport.cjs');

// Actual app + feature + controller rendering with intercepted WebRTC transport.
// These lifecycle checks do not validate real audio, pronunciation, cost or a provider.
(async () => {
  const ports = process.argv.slice(2).length ? process.argv.slice(2) : ['5174'];
  for (const port of ports) assert.match(port, /^\d{4,5}$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true,
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/lang-lessons-browser-config', XDG_CACHE_HOME: '/tmp/lang-lessons-browser-cache' } });
  async function setup(port, viewport) {
    const origin = `http://127.0.0.1:${port}`;
    const context = await browser.newContext({ viewport, hasTouch: true });
    const transport = await installBrowserTransport(context, origin);
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
    return { context, page, transport, errors };
  }
  async function startTutor(page) {
    await page.locator('header').getByRole('button', { name: 'Start tutor', exact: true }).click();
  }
  function callStarts(transport) {
    return transport.learningCalls.filter(path => path === '/api/learning/session/start-call').length;
  }
  async function ready(page) {
    await readyLiveCall(page);
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'Mute microphone' && !button.disabled));
    assert.equal(await page.getByRole('button', { name: 'Stop tutor', exact: true }).count(), 1);
    assert.equal(await page.locator('header .voice-status-badge').innerText(), '');
    const aligned = await page.locator('header').evaluate(header => {
      const call = header.querySelector('.voice-status-badge').getBoundingClientRect();
      const profile = header.querySelector('.profile-avatar').getBoundingClientRect();
      return Math.abs(call.y + call.height / 2 - profile.y - profile.height / 2) < 1 && call.width >= 44 && call.height >= 44;
    });
    assert.equal(aligned, true, 'Call and profile controls share one aligned row with a usable call target');
  }
  async function openVoiceError(page) {
    await page.locator('.voice-call-error').waitFor();
    await page.locator('header').getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
    assert.equal(await page.getByRole('dialog', { name: 'Voice call details', exact: true }).count(), 0);
  }
  async function assertReleased(page) {
    const state = await inspectTransport(page);
    assert.ok(state.tracks.every(track => track.stopped));
    assert.equal(state.streamsClosed, state.streamsOpened);
    assert.ok(state.peers.every(peer => peer.closed && peer.channel === 'closed'));
  }
  async function interruptReply(page) {
    // Audio events are injected. Verify the actual controls and outgoing data channel commands.
    const callBar = page.locator('.voice-call-bar');
    const height = await callBar.evaluate(bar => bar.offsetHeight);
    await assessSpeech(page, 'Can I have a hint?', [], 'fixture-question', true);
    const interrupt = page.getByRole('button', { name: 'Interrupt tutor', exact: true });
    await interrupt.waitFor();
    assert.ok(await interrupt.evaluate(button => {
      const bounds = button.getBoundingClientRect();
      return button.offsetHeight >= 44 && bounds.left >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight;
    }), 'Interrupt is a visible touch target');
    assert.equal(await callBar.evaluate(bar => bar.offsetHeight), height, 'The call controls do not move the exercise during speech');
    await interrupt.tap();
    await page.getByText('Ready to talk', { exact: true }).waitFor();
    const stop = await page.evaluate(() => window.__voiceTransportFixture.messages.at(-1));
    assert.equal(stop.type, 'session.instructions.append');
    assert.match(stop.content, /stop speaking/i);
    assert.equal((await inspectTransport(page)).peers[0].closed, false);
  }
  try {
    for (const port of ports) {
      for (const viewport of process.env.LIFECYCLE_ONLY === '1' ? [] : [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1024, height: 768 }]) {
        for (const [name, mode] of [['Picture', 'verb-image'], ['Verb', 'verb-visible'], ['Sentence', 'sentence']]) {
          const { context, page, transport, errors } = await setup(port, viewport);
          await page.getByRole('link', { name: `Start ${name} practice`, exact: true }).click(); await startTutor(page); await ready(page);
          const call = page.locator('header');
          const exercise = page.locator(mode === 'sentence' ? '.ll-sentences[data-exercise-id]' : '.verbs-lesson');
          const attribute = mode === 'sentence' ? 'data-exercise-id' : 'data-exercise';
          const firstId = await exercise.getAttribute(attribute);
          assert.ok(firstId); assert.equal(transport.sessionRequests, 1);
          assert.equal((await inspectTransport(page)).mediaCalls, 1);
          if (mode === 'sentence') await interruptReply(page);
          assert.doesNotMatch(await page.locator('body').innerText(), /mock|session mode|ask your coach a question/i);
          assert.equal(await page.getByRole('region', { name: 'Coach response', exact: true }).count(), 0);
          assert.equal(await page.locator('.ll-progress:visible').count(), 0);
          if (mode === 'verb-image') assert.equal(await exercise.locator('.ll-cue img').evaluate(image => image.complete && image.naturalWidth > 0), true);
          if (mode !== 'sentence') {
            const label = mode === 'verb-image' ? 'Base form' : 'Past';
            await page.getByRole('textbox', { name: label, exact: true }).fill('zzzz');
            await page.locator('.ll-incorrect').first().waitFor();
          }
          assert.equal(await page.getByRole('button', { name: 'Your progress', exact: true }).count(), 0);
          assert.equal(await exercise.getAttribute(attribute), firstId);
          await page.getByRole('button', { name: 'Preferences', exact: true }).click();
          await page.getByRole('navigation', { name: 'Preferences sections' }).getByRole('button', { name: 'Appearance', exact: true }).click();
          await page.getByLabel('Theme', { exact: true }).selectOption('dark');
          await page.getByRole('navigation', { name: 'Preferences sections' }).getByRole('button', { name: 'Learning', exact: true }).click();
          await page.getByLabel('Grammar difficulty', { exact: true }).selectOption('2');
          await page.getByRole('button', { name: 'Close preferences', exact: true }).click();
          assert.equal(await exercise.getAttribute(attribute), firstId); assert.equal(transport.sessionRequests, 1);
          await page.getByRole('button', { name: 'Mute microphone', exact: true }).click();
          assert.equal((await inspectTransport(page)).tracks[0].enabled, false);
          await page.getByRole('button', { name: 'Unmute microphone', exact: true }).click();
          assert.equal((await inspectTransport(page)).tracks[0].enabled, true);
          const pausedRelease = page.waitForResponse(response => response.url().endsWith('/api/realtime/session/end'));
          await call.getByRole('button', { name: 'Stop tutor', exact: true }).click();
          await pausedRelease; assert.equal(transport.releaseRequests, 1);
          await call.getByRole('button', { name: 'Start tutor', exact: true }).waitFor(); await assertReleased(page);
          assert.equal(await exercise.getAttribute(attribute), firstId);
          await call.getByRole('button', { name: 'Start tutor', exact: true }).click(); await ready(page);
          assert.equal(transport.sessionRequests, 2); assert.equal((await inspectTransport(page)).mediaCalls, 2);
          assert.equal(await exercise.getAttribute(attribute), firstId);
          assert.equal(await page.getByRole('button', { name: /^(Resources|Reference table)$/ }).count(), 0);
          assert.equal(await exercise.getAttribute(attribute), firstId);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          const reachable = await page.locator('.lesson-panel').evaluate(panel => {
            panel.scrollTop = panel.scrollHeight;
            const bounds = panel.getBoundingClientRect();
            const exercise = panel.querySelector('.ll-exercise').getBoundingClientRect();
            return exercise.bottom <= bounds.bottom && bounds.bottom <= innerHeight && panel.scrollWidth <= panel.clientWidth;
          });
          assert.ok(reachable, `${mode} stays reachable inside the scrolling panel at 200% text`);
          await page.evaluate(() => { document.documentElement.style.fontSize = ''; document.querySelector('.lesson-panel').scrollTop = 0; });
          if (port === ports[0] && [390, 1024].includes(viewport.width)) await page.screenshot({ path: `/tmp/lang-lessons-voice-ui-final-${mode}-${viewport.width}.png`, fullPage: true });
          const routeRelease = page.waitForResponse(response => response.url().endsWith('/api/realtime/session/end'));
          await page.getByRole('link', { name: 'All lessons', exact: true }).click();
          await page.getByRole('button', { name: 'Leave session', exact: true }).click(); await routeRelease;
          await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor(); await assertReleased(page);
          assert.equal(transport.releaseRequests, 2);
          const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('lang-lessons.account-settings.v1:browser-fixture-student')).settings);
          assert.deepEqual(Object.keys(persisted).sort(), ['appIcon', 'difficulty', 'helpEnabled', 'learningLanguage', 'navigationSounds', 'notificationSounds', 'preferredMode', 'schemaVersion', 'sentenceTense', 'soundEnabled', 'soundPack', 'soundVolume', 'theme', 'untimedHelp']);
          assert.equal(persisted.appIcon, 'duo');
          assert.equal(persisted.learningLanguage, 'en');
          assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []);
          console.log(JSON.stringify({ status: 'passed', mode, port, viewport, evidence: 'actual app rendering; mocked browser transport; no real microphone/provider', checks: ['one explicit Live connection', ...(mode === 'sentence' ? ['committed audio before transcript', 'Live tap interruption'] : []), 'progress home-only', 'settings preserve exercise/session', 'microphone mute', 'pause release/resume', 'reference home-only', 'route cleanup', '200% text/reflow', 'preferences-only storage', 'no external requests'] }));
          await context.close();
        }
      }
      // Cancellation and failures need no viewport duplication. They target resource ownership.
      const viewport = { width: 390, height: 844 };
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click();
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        let release; transport.statusBarrier = new Promise(resolve => { release = resolve; });
        const pendingStatus = page.waitForRequest(request => request.url().endsWith('/api/realtime/status'));
        await startTutor(page); await pendingStatus;
        await page.getByText('Connecting voice…', { exact: true }).waitFor();
        await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        release();
        assert.equal((await inspectTransport(page)).mediaCalls, 0);
        assert.equal(callStarts(transport), 0);
        assert.equal(transport.sessionRequests, 0);
        assert.deepEqual(errors, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('link', { name: 'Start Verb practice', exact: true }).click();
        const past = page.getByRole('textbox', { name: 'Past', exact: true });
        await past.fill('unfinished');
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        const entryChecks = transport.statusRequests;
        assert.ok(entryChecks >= 1);
        const preflight = page.waitForResponse(response => response.url().endsWith('/api/realtime/status'));
        await startTutor(page); await ready(page);
        assert.equal((await preflight).request().method(), 'GET');
        assert.equal(transport.statusRequests, entryChecks + 1, 'One readiness check per authenticated start');
        assert.equal(callStarts(transport), 1);
        const switchLesson = page.getByRole('link', { name: 'Sentence practice', exact: true });
        await switchLesson.click();
        const keep = page.getByRole('button', { name: 'Keep practicing', exact: true });
        await keep.waitFor();
        assert.ok(await keep.evaluate(button => button === document.activeElement), 'Call exit defaults to keeping the lesson');
        await keep.click();
        assert.equal(await past.inputValue(), 'unfinished');
        assert.equal(transport.releaseRequests, 0);
        assert.equal(transport.learningCalls.filter(path => path.endsWith('/session/enter')).length, 1);
        await switchLesson.click();
        await page.getByRole('button', { name: 'Leave session', exact: true }).click();
        await page.getByRole('textbox', { name: 'English translation', exact: true }).waitFor();
        await assertReleased(page);
        assert.equal(transport.releaseRequests, 1);
        await page.getByRole('link', { name: 'Verb practice', exact: true }).click();
        assert.equal(await past.inputValue(), 'unfinished');
        assert.equal(transport.sessionRequests, 1);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []);
        await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        transport.enabled = false;
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click();
        const unavailable = page.getByRole('button', { name: 'Voice unavailable', exact: true }); await unavailable.waitFor();
        assert.equal(await unavailable.isDisabled(), true); assert.equal(transport.sessionRequests, 0);
        assert.equal(transport.learningCalls.includes('/api/learning/session/start-call'), false);
        transport.enabled = true;
        await page.getByRole('button', { name: 'Check voice availability', exact: true }).click();
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        assert.equal((await inspectTransport(page)).mediaCalls, 0); assert.equal(transport.sessionRequests, 0);
        assert.equal(transport.learningCalls.includes('/api/learning/session/start-call'), false);
        await startTutor(page); await ready(page);
        assert.equal(transport.sessionRequests, 1); assert.equal((await inspectTransport(page)).mediaCalls, 1);
        await endLiveCall(page);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click();
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        transport.enabled = false; await startTutor(page);
        const unavailable = page.getByRole('button', { name: 'Voice unavailable', exact: true }); await unavailable.waitFor();
        assert.equal(await unavailable.isDisabled(), true); assert.equal(transport.sessionRequests, 0);
        assert.equal(transport.learningCalls.includes('/api/learning/session/start-call'), false);
        assert.equal((await inspectTransport(page)).mediaCalls, 0);
        transport.enabled = true;
        await page.getByRole('button', { name: 'Check voice availability', exact: true }).click();
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        assert.equal(await page.locator('.voice-call-error').count(), 0);
        assert.equal(transport.sessionRequests, 0); assert.equal((await inspectTransport(page)).mediaCalls, 0);
        await startTutor(page); await ready(page);
        assert.equal(transport.sessionRequests, 1);
        await endLiveCall(page);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('button', { name: 'Preferences', exact: true }).click();
        await page.getByRole('navigation', { name: 'Preferences sections' }).getByRole('button', { name: 'Learning', exact: true }).click();
        await page.getByLabel('Grammar difficulty', { exact: true }).selectOption('3');
        await page.getByLabel('Vocabulary difficulty', { exact: true }).selectOption('3');
        await page.getByRole('button', { name: 'Close preferences', exact: true }).click();
        await page.getByRole('link', { name: 'Start Sentence practice', exact: true }).click();
        await page.getByRole('heading', { name: 'Sentence practice', exact: true, level: 1 }).waitFor();
        await page.locator('header').getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        const prompt = page.locator('.ll-spanish');
        const first = await prompt.innerText();
        const difficultyOf = text => sentences.find(sentence => sentence.prompt_es === text)?.difficulty;
        assert.deepEqual(difficultyOf(first), { grammar: 3, vocabulary: 3 });
        const answer = page.getByRole('textbox', { name: 'English translation', exact: true });
        await answer.fill('The');
        assert.equal((await inspectTransport(page)).mediaCalls, 0); assert.equal(transport.sessionRequests, 0); assert.ok(transport.statusRequests >= 1);
        await page.getByRole('button', { name: 'Preferences', exact: true }).click();
        await page.getByRole('navigation', { name: 'Preferences sections' }).getByRole('button', { name: 'Learning', exact: true }).click();
        await page.getByLabel('Grammar difficulty', { exact: true }).selectOption('1');
        await page.getByLabel('Vocabulary difficulty', { exact: true }).selectOption('1');
        await page.getByRole('button', { name: 'Close preferences', exact: true }).click();
        assert.equal(await prompt.innerText(), first);
        assert.equal(await answer.inputValue(), 'The');
        await page.getByRole('button', { name: 'Next sentence', exact: true }).click();
        await page.getByText(first, { exact: true }).waitFor({ state: 'detached' });
        assert.deepEqual(difficultyOf(await prompt.innerText()), { grammar: 1, vocabulary: 1 });
        await startTutor(page); await ready(page);
        assert.equal(await page.locator('.ll-sentences[data-exercise-id]').count(), 1);
        assert.equal((await inspectTransport(page)).mediaCalls, 1); assert.equal(transport.sessionRequests, 1);
        await endLiveCall(page);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        transport.sessionStatus = 503;
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click(); await startTutor(page);
        await openVoiceError(page); await assertReleased(page);
        assert.equal(transport.sessionRequests, 1);
        transport.sessionStatus = 200;
        await startTutor(page); await ready(page);
        assert.equal(transport.sessionRequests, 2); assert.equal((await inspectTransport(page)).mediaCalls, 2);
        await endLiveCall(page);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.evaluate(() => { window.__voiceTransportFixture.mediaError = 'NotAllowedError'; });
        await page.getByRole('link', { name: 'Start Verb practice', exact: true }).click(); await startTutor(page);
        await openVoiceError(page);
        assert.equal(await page.locator('.verbs-system-error').count(), 0, 'Only the actionable microphone error is shown');
        assert.equal(transport.sessionRequests, 0); assert.equal((await inspectTransport(page)).mediaCalls, 1);
        await page.evaluate(() => { window.__voiceTransportFixture.mediaError = null; });
        await startTutor(page); await ready(page);
        assert.equal(transport.sessionRequests, 1);
        await endLiveCall(page);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('link', { name: 'Start Sentence practice', exact: true }).click();
        await startTutor(page); await ready(page);
        const released = page.waitForResponse(response => response.url().endsWith('/api/realtime/session/end'));
        await page.evaluate(() => window.__voiceTransportFixture.tracks[0].dispatchEvent(new Event('ended')));
        await released; await openVoiceError(page); await assertReleased(page);
        assert.match(await page.locator('.voice-call-error').innerText(), /microphone/i);
        assert.equal(await page.locator('.ll-sentences [role=alert]').count(), 0, 'Do not duplicate the root call error');
        assert.equal(transport.sessionRequests, 1);
        await startTutor(page); await ready(page);
        assert.equal(transport.sessionRequests, 2);
        await page.evaluate(() => {
          const item_id = 'ending-during-assessment';
          window.__voiceTransportFixture.publish({ type: 'input_audio_buffer.speech_started', item_id },
            { type: 'input_audio_buffer.speech_stopped', item_id }, { type: 'input_audio_buffer.committed', item_id });
        });
        await page.waitForFunction(() => window.__voiceTransportFixture.assessments.length === 1);
        await endLiveCall(page); await assertReleased(page);
        assert.equal(await page.locator('.voice-call-error, .ll-sentences [role=alert]').count(), 0,
          'Ending a call with an assessment pending must not display an outage');
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.evaluate(() => { window.__voiceTransportFixture.deferMedia = true; });
        await page.getByRole('link', { name: 'Start Sentence practice', exact: true }).click(); await startTutor(page);
        await page.waitForFunction(() => window.__voiceTransportFixture.mediaCalls === 1);
        await page.getByRole('link', { name: 'All lessons', exact: true }).click();
        await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
        await page.evaluate(() => window.__voiceTransportFixture.resolveMedia());
        await page.waitForFunction(() => window.__voiceTransportFixture.tracks.length === 1 && window.__voiceTransportFixture.tracks[0].stopped);
        assert.equal(transport.sessionRequests, 0); assert.equal((await inspectTransport(page)).peers.length, 0);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click(); await startTutor(page); await ready(page);
        let release; transport.releaseBarrier = new Promise(resolve => { release = resolve; });
        const pendingRelease = page.waitForRequest(request => request.url().endsWith('/api/realtime/session/end'));
        await page.getByRole('link', { name: 'All lessons', exact: true }).click();
        await page.getByRole('button', { name: 'Leave session', exact: true }).click(); await pendingRelease;
        await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
        await page.getByRole('link', { name: 'Start Verb practice', exact: true }).click();
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        const nextPreflight = page.waitForResponse(response => response.url().endsWith('/api/realtime/status'));
        await startTutor(page); await nextPreflight;
        await page.locator('header').getByRole('button', { name: 'Stop tutor', exact: true }).waitFor();
        assert.equal((await inspectTransport(page)).mediaCalls, 1); assert.equal(transport.sessionRequests, 1);
        assert.equal(callStarts(transport), 1, 'Pending release blocks a new call segment across lessons');
        release(); await ready(page);
        assert.equal(callStarts(transport), 2);
        assert.equal((await inspectTransport(page)).mediaCalls, 2); assert.equal(transport.sessionRequests, 2);
        await endLiveCall(page);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click(); await startTutor(page); await ready(page);
        transport.releaseStatus = 503;
        const failedRelease = page.waitForResponse(response => response.url().endsWith('/api/realtime/session/end'));
        const stopped = page.waitForResponse(response => response.url().endsWith('/api/learning/session/stop-call'));
        await page.locator('header').getByRole('button', { name: 'Stop tutor', exact: true }).click();
        await Promise.all([failedRelease, stopped]);
        await startTutor(page);
        await openVoiceError(page);
        assert.equal((await inspectTransport(page)).mediaCalls, 1); assert.equal(transport.sessionRequests, 1);
        assert.equal(callStarts(transport), 1, 'Failed release blocks a new call segment');
        transport.releaseStatus = 200;
        await startTutor(page); await ready(page);
        assert.equal(callStarts(transport), 2, 'Explicit retry allocates a single replacement segment');
        assert.equal((await inspectTransport(page)).mediaCalls, 2); assert.equal(transport.sessionRequests, 2);
        await endLiveCall(page);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        let release; transport.statusBarrier = new Promise(resolve => { release = resolve; });
        const pendingStatus = page.waitForRequest(request => request.url().endsWith('/api/realtime/status'));
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click(); await pendingStatus;
        assert.equal(await page.getByRole('button', { name: 'Checking voice availability', exact: true }).isDisabled(), true);
        await page.getByRole('link', { name: 'All lessons', exact: true }).click();
        await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
        release();
        assert.equal((await inspectTransport(page)).mediaCalls, 0); assert.equal(transport.sessionRequests, 0);
        assert.equal(transport.learningCalls.includes('/api/learning/session/start-call'), false);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click();
        await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
        let release; transport.statusBarrier = new Promise(resolve => { release = resolve; });
        const pendingStatus = page.waitForRequest(request => request.url().endsWith('/api/realtime/status'));
        await startTutor(page); await pendingStatus;
        await page.getByRole('link', { name: 'All lessons', exact: true }).click();
        await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor(); release();
        assert.equal((await inspectTransport(page)).mediaCalls, 0); assert.equal(transport.sessionRequests, 0);
        assert.equal(transport.learningCalls.includes('/api/learning/session/start-call'), false);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      {
        const { context, page, transport, errors } = await setup(port, viewport);
        let release; transport.sessionBarrier = new Promise(resolve => { release = resolve; });
        const pendingSession = page.waitForRequest(request => request.url().endsWith('/api/realtime/session'));
        await page.getByRole('link', { name: 'Start Picture practice', exact: true }).click(); await startTutor(page);
        await pendingSession;
        await page.getByRole('link', { name: 'All lessons', exact: true }).click();
        await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor(); release();
        await assertReleased(page); assert.equal(transport.sessionRequests, 1);
        assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []); await context.close();
      }
      console.log(JSON.stringify({ status: 'passed', port, evidence: 'mocked browser transport only', checks: ['difficulty applies to the next prompt and preserves the draft before starting voice', 'broker error explicit retry', 'microphone denial explicit retry', 'microphone loss releases the call and allows explicit retry', 'late microphone cancellation', 'pending preflight cancellation', 'pending broker cancellation', 'cross-lesson release gate', 'failed release blocks new call until retry'] }));
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
