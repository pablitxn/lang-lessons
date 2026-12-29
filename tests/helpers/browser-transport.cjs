const assert = require('node:assert/strict');

/** Test-only browser transport. No physical microphone or provider is used. */
async function installBrowserTransport(context, origin, options = {}) {
  const fixture = {
    enabled: options.enabled ?? true, sessionStatus: 200, sessionFailure: options.sessionFailure ?? null, statusRequests: 0,
    sessionRequests: 0, releaseRequests: 0, releaseStatus: 200, externalRequests: [],
    statusBarrier: null, sessionBarrier: null, releaseBarrier: null, progressBarrier: null, closeBarrier: null, learningCalls: [],
  };
  const sessions = new Map(); const operations = new Map(); const eventReceipts = new Map();
  const verbLevels = new Map();
  let sequence = 0; let timeZone = null; let currentSessionId = null;
  let preferences = { settings: options.settings ?? null, revision: options.settings ? 1 : 0 };
  await context.route('**/*', async route => {
    const request = route.request(); const url = new URL(request.url());
    if (url.origin !== origin) {
      fixture.externalRequests.push(request.url()); await route.abort(); return;
    }
    if (url.pathname === '/api/learning/config') {
      await route.fulfill({ status: 200, json: { accountsEnabled: options.accountsEnabled ?? true } }); return;
    }
    if (url.pathname === '/api/me') {
      await route.fulfill({ status: 200, json: { id: 'browser-fixture-student', role: 'student', capabilities: { granted: ['practice:own', 'timezone:own'] } } }); return;
    }
    // Mock only HTTP boundaries; main.tsx, account composition, durable queues,
    // lifecycle and navigation are the shipped implementations.
    if (url.pathname.startsWith('/api/learning/')) {
      fixture.learningCalls.push(url.pathname);
      if (url.pathname === '/api/learning/progress' && fixture.progressBarrier) await fixture.progressBarrier;
      if (url.pathname === '/api/learning/session/confirm-close' && fixture.closeBarrier) await fixture.closeBarrier;
      const body = request.method() === 'POST' ? request.postDataJSON() : null;
      const sessionId = body?.sessionId ?? url.searchParams.get('sessionId');
      let row = sessions.get(sessionId); let result;
      const snapshot = () => ({ sessionId, mode: row.mode, status: row.status, revision: row.revision });
      switch (url.pathname) {
        case '/api/learning/session/enter': {
          const existing = [...sessions].find(([, session]) => session.mode === body.mode && session.status === 'open');
          const id = existing?.[0] ?? `fixture-session-${++sequence}`;
          if (!existing) sessions.set(id, { mode: body.mode, status: 'open', revision: 0, journal: 0, epoch: 0, close: null });
          currentSessionId = id;
          const selected = sessions.get(id);
          result = { session: { sessionId: id, mode: selected.mode, status: selected.status, revision: selected.revision }, callState: 'none' };
          if (request.headers()['x-learning-written-stream'] === 'open') {
            result.writtenStreamId = `fixture-stream-${++sequence}`;
          }
          break;
        }
        case '/api/learning/session/current': {
          const selected = sessions.get(currentSessionId);
          result = selected?.status === 'open' ? { session: { sessionId: currentSessionId, mode: selected.mode, status: selected.status, revision: selected.revision }, callState: 'none' } : null; break;
        }
        case '/api/learning/verb-levels': {
          assert.equal(request.headers()['x-learning-account'], 'browser-fixture-student');
          if (!body) {
            result = { totals: { en: 25, fr: require('../../content/fr/verbs.json').verbs.length, pt: require('../../content/pt/verbs.json').verbs.length }, items: [...verbLevels.values()] };
          } else {
            const { verbId, level, expectedRevision } = body;
            if ((verbLevels.get(verbId)?.revision ?? 0) !== expectedRevision) {
              await route.fulfill({ status: 409, json: { error: 'conflict' } }); return;
            }
            result = { verbId, level, revision: expectedRevision + 1 };
            verbLevels.set(verbId, result);
          }
          break;
        }
        case '/api/learning/preferences':
          if (body) {
            if (body.expectedRevision !== preferences.revision) { await route.fulfill({ status: 409, json: { error: 'Revision conflict' } }); return; }
            preferences = { settings: body.settings, revision: preferences.revision + 1 };
          }
          result = preferences; break;
        case '/api/learning/time-zone':
          if (body) { assert.equal(body.expectedRevision, timeZone?.revision ?? 0); timeZone = { timeZone: body.timeZone, revision: (timeZone?.revision ?? 0) + 1, effectiveAt: new Date().toISOString() }; }
          result = timeZone; break;
        case '/api/learning/session/create': {
          if (operations.has(body.operationId)) { result = operations.get(body.operationId); break; }
          const id = `fixture-session-${++sequence}`;
          sessions.set(id, { mode: body.mode, status: 'open', revision: 0, journal: 0, epoch: 0, close: null });
          result = { sessionId: id, mode: body.mode, status: 'open', revision: 0 }; operations.set(body.operationId, result); break;
        }
        case '/api/learning/session': assert.ok(row); result = snapshot(); break;
        case '/api/learning/session/start-call': assert.equal(body.expectedRevision, row.revision); row.revision++; row.epoch++; result = { session: snapshot(), segment: { sessionId, segmentId: `fixture-segment-${++sequence}`, connectionEpoch: row.epoch } }; break;
        case '/api/learning/session/stop-call': assert.equal(body.expectedRevision, row.revision); row.revision++; result = snapshot(); break;
        case '/api/learning/session/confirm-close':
          assert.equal(body.expectedRevision, row.revision); assert.equal(body.finalProgress.journalRevision, row.journal);
          row.status = 'closed'; row.revision++; result = row.close = { sessionId, operationId: body.operationId, status: 'closed', revision: row.revision, feedback: row.epoch ? 'insufficient-evidence' : 'not-requested' }; break;
        case '/api/learning/session/close': result = row.close; break;
        case '/api/learning/usage/client-call': assert.ok(body.segment); assert.ok(Array.isArray(body.intervals)); result = { status: 'recorded' }; break;
        case '/api/learning/usage/open': assert.ok(row); result = { streamId: `fixture-stream-${++sequence}` }; break;
        case '/api/learning/usage/written': result = { eventId: body.eventId, sequence: body.sequence, intervalId: null, observedAt: new Date().toISOString(), status: 'recorded' }; break;
        case '/api/learning/failed-feedback': result = { items: [], nextCursor: null }; break;
        case '/api/learning/open-sessions': result = { items: options.recoveryEnabled ? [...sessions].filter(([, value]) => value.status === 'open').map(([id, value]) => ({ sessionId: id, mode: value.mode, status: value.status, revision: value.revision })) : [], nextCursor: null }; break;
        case '/api/learning/session/history': assert.ok(row); result = { sessionId, hadConnectedCall: false }; break;
        case '/api/learning/session/reconcile': assert.ok(row); result = { sessionId, status: 'reconciled' }; break;
        case '/api/learning/recovery': assert.ok(row); result = { session: snapshot(), progress: { sessionId, journalRevision: row.journal }, activeSegments: [], feedback: null }; break;
        case '/api/learning/instance/issue': result = operations.get(body.operationId) ?? { sessionId, exerciseId: `fixture-instance-${++sequence}`, generation: 0 }; operations.set(body.operationId, result); break;
        case '/api/learning/progress': {
          assert.ok(row);
          const acknowledgments = body.map(event => {
            const previous = eventReceipts.get(event.eventId);
            if (previous) return { ...previous, status: 'duplicate' };
            const receipt = { eventId: event.eventId, status: 'accepted', committedRevision: ++row.journal }; eventReceipts.set(event.eventId, receipt); return receipt;
          });
          result = { status: 'committed', acknowledgments, current: { sessionId, journalRevision: row.journal } }; break;
        }
        default: throw new Error(`Unexpected learning fixture request: ${url.pathname}`);
      }
      await route.fulfill({ status: 200, json: result }); return;
    }
    if (url.pathname === '/api/realtime/status') {
      fixture.statusRequests += 1;
      if (fixture.statusBarrier) await fixture.statusBarrier;
      await route.fulfill({ status: 200, json: { enabled: fixture.enabled } }).catch(() => {}); return;
    }
    if (url.pathname === '/api/realtime/session') {
      fixture.sessionRequests += 1;
      assert.equal(request.method(), 'POST'); assert.match(request.postDataJSON().sdp, /^v=0/);
      if (fixture.sessionBarrier) await fixture.sessionBarrier;
      await route.fulfill({ status: fixture.sessionStatus, json: fixture.sessionStatus === 200
        ? { provider: 'live', sdp: 'v=0\r\ns=Browser transport fixture\r\n', maxDurationSeconds: 600, releaseToken: 'fixture-release-token-00000000000000' }
        : fixture.sessionFailure ?? { error: 'Test transport rejected this session.' } }).catch(() => {}); return;
    }
    if (url.pathname === '/api/realtime/session/end') {
      fixture.releaseRequests += 1;
      assert.equal(request.method(), 'POST');
      assert.equal(request.postDataJSON().releaseToken, 'fixture-release-token-00000000000000');
      if (fixture.releaseBarrier) await fixture.releaseBarrier;
      await route.fulfill({ status: fixture.releaseStatus, json: { ended: fixture.releaseStatus === 200 } }).catch(() => {}); return;
    }
    // Any future API path must be explicitly added to this test boundary.
    if (url.pathname.startsWith('/api/')) {
      await route.abort(); throw new Error(`Unexpected API request in browser fixture: ${url.pathname}`);
    }
    await route.continue();
  });
  await context.addInitScript(() => {
    const fixture = {
      mediaCalls: 0, tracks: [], peers: [], messages: [], assessments: [], pendingMedia: [], deferMedia: false, mediaError: null,
      streamsOpened: 0, streamsClosed: 0, outputEnd: 0,
      resolveMedia() { this.pendingMedia.splice(0).forEach(resolve => resolve()); },
      publish(...events) {
        const peer = this.peers.at(-1);
        if (!peer?.stream || peer.closed) throw new Error('No active assessment stream');
        // The real reader must handle split records as well as several per chunk.
        const bytes = new TextEncoder().encode(events.map(event => JSON.stringify(event) + '\n').join(''));
        peer.stream.enqueue(bytes.slice(0, 7));
        peer.stream.enqueue(bytes.slice(7));
      },
      live(event) {
        const peer = this.peers.at(-1);
        if (peer.channel.readyState !== 'open') throw new Error('No active Live data channel');
        peer.channel.onmessage({ data: JSON.stringify(event) });
      },
    };
    window.__voiceTransportFixture = fixture;
    // Playwright route.fulfill cannot stream a long-running response. Model
    // only the two same-origin assessment routes in the page for this fixture.
    const fetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.origin === location.origin && url.pathname === '/api/realtime/session' && init?.method === 'POST') {
        const peer = fixture.peers.at(-1);
        if (peer) peer.voice = JSON.parse(init.body).voice ?? 'calandria';
      }
      if (url.origin !== location.origin || !/^\/api\/realtime\/session\/(events|assessment)$/.test(url.pathname)) {
        return fetch(input, init);
      }
      const peer = fixture.peers.at(-1);
      const body = JSON.parse(init.body);
      if (!peer || peer.closed || init.method !== 'POST' || init.credentials !== 'same-origin'
        || body.releaseToken !== 'fixture-release-token-00000000000000') throw new Error('Invalid fixture assessment request');
      init.signal.throwIfAborted();
      if (url.pathname.endsWith('/events')) {
        if (peer.stream || Object.keys(body).length !== 1) throw new Error('Invalid assessment subscription');
        return new Response(new ReadableStream({ start(controller) {
          peer.stream = controller;
          fixture.streamsOpened++;
          init.signal.addEventListener('abort', () => {
            fixture.streamsClosed++;
            peer.stream = null;
            controller.close();
          }, { once: true });
        } }), { headers: { 'Content-Type': 'application/x-ndjson' } });
      }
      if (!peer.stream || !['lesson.request', 'response.cancel', 'lesson.assess'].includes(body.message?.type)) {
        throw new Error('Invalid assessment command');
      }
      fixture.assessments.push(body.message);
      return Response.json({ accepted: true }, { status: 202 });
    };
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => {
      fixture.mediaCalls += 1;
      if (fixture.mediaError) throw new DOMException('Test microphone permission was denied.', fixture.mediaError);
      if (fixture.deferMedia) await new Promise(resolve => fixture.pendingMedia.push(resolve));
      const track = Object.assign(new EventTarget(), {
        kind: 'audio', readyState: 'live', enabled: true, stopped: false,
        stop() { this.stopped = true; this.readyState = 'ended'; },
      });
      fixture.tracks.push(track);
      return { getTracks: () => [track], getAudioTracks: () => [track] };
    } });
    window.RTCPeerConnection = class {
      constructor() { this.closed = false; this.connectionState = 'new'; fixture.peers.push(this); }
      addTrack() {}
      createDataChannel() {
        this.channel = { readyState: 'connecting', send: value => fixture.messages.push(JSON.parse(value)),
          close() { this.readyState = 'closed'; this.onclose?.(); } };
        return this.channel;
      }
      async createOffer() { return { type: 'offer', sdp: 'v=0\r\ns=Browser transport fixture\r\n' }; }
      async setLocalDescription() {}
      async setRemoteDescription() {
        this.connectionState = 'connected'; this.channel.readyState = 'open'; this.channel.onopen?.();
        fixture.live({ type: 'session.started', session: { id: `live_fixture_${fixture.peers.length}`,
          model: 'gpt-live-1.2', audio: { output: { voice: this.voice ?? 'calandria' } } } });
      }
      close() { this.closed = true; this.connectionState = 'closed'; }
    };
    Math.random = () => 0;
  });
  return fixture;
}

async function inspectTransport(page) {
  return page.evaluate(() => {
    const fixture = window.__voiceTransportFixture;
    return { mediaCalls: fixture.mediaCalls, streamsOpened: fixture.streamsOpened, streamsClosed: fixture.streamsClosed,
      tracks: fixture.tracks.map(track => ({ enabled: track.enabled, stopped: track.stopped })),
      peers: fixture.peers.map(peer => ({ closed: peer.closed, channel: peer.channel?.readyState })) };
  });
}

/** Assess a committed item before its display transcript arrives, then simulate
 * the matching Live transcript on the separate WebRTC channel. No real media. */
async function assessSpeech(page, text, obligations, item, question = false) {
  const before = await page.evaluate(item_id => {
    const fixture = window.__voiceTransportFixture;
    const before = { assessments: fixture.assessments.length, messages: fixture.messages.length };
    fixture.publish({ type: 'input_audio_buffer.speech_started', item_id },
      { type: 'input_audio_buffer.speech_stopped', item_id }, { type: 'input_audio_buffer.committed', item_id });
    return before;
  }, item);
  await page.waitForFunction(count => window.__voiceTransportFixture.assessments.length > count, before.assessments, { timeout: 5000 });
  await page.getByText('Ready to talk', { exact: true }).waitFor();
  await page.evaluate(({ text, obligations, item_id, question }) => {
    const fixture = window.__voiceTransportFixture;
    const message = fixture.assessments.at(-1);
    if (message.itemId !== item_id || !message.lessonId || !message.requestId || message.response || message.instructions
      || (message.type !== 'lesson.assess' && message.kind !== 'assessment')
      || !obligations.every(key => message.targets?.includes(key))) throw new Error('Missing compact audio assessment');
    const requestId = message.requestId;
    const response = { id: `response-${requestId}`, metadata: { request_id: requestId } };
    // Simulated Live captions and no real remote media. The speaker can open
    // before the independent assessment has returned a function call.
    HTMLMediaElement.prototype.play = async () => {};
    fixture.live({ type: 'session.input_transcript.delta', delta: text, start_ms: fixture.outputEnd, end_ms: fixture.outputEnd += 500 });
    fixture.live({ type: 'session.output_transcript.delta', delta: 'Fijate en el contexto de la frase.',
      start_ms: fixture.outputEnd, end_ms: fixture.outputEnd += 1000 });
    fixture.publish({ type: 'response.created', response },
      { type: 'conversation.item.input_audio_transcription.completed', item_id, transcript: text },
      { type: 'response.done', response: { ...response, status: 'completed', usage: { input_token_details: { audio_tokens: 10 } },
        output: [{ type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({ requestId,
          results: obligations.map(obligation => ({ obligation, status: 'accepted', audioClear: true, feedback: 'Injected browser fixture verdict.' })),
          intent: question ? 'question' : 'practice', coachText: question ? '¿Qué mensaje quieres comunicar?' : '' }) }],
      } });
  }, { text, obligations, item_id: item, question });
  const count = await page.evaluate(offset => {
    const fixture = window.__voiceTransportFixture;
    if (fixture.messages.slice(offset).some(message => message.type === 'session.instructions.append'
      && message.content.includes('<say>'))) throw new Error('An oral assessment cannot dictate the spoken reply');
    return fixture.assessments.length;
  }, before.messages);
  assert.equal(count, before.assessments + 1, 'Late transcription must not create another assessment');
  await page.getByRole('button', { name: 'Interrupt tutor', exact: true }).waitFor();
  if (!question) await page.getByText('Ready to talk', { exact: true }).waitFor();
}

async function readyLiveCall(page) {
  await page.waitForFunction(() => {
    const fixture = window.__voiceTransportFixture;
    const peer = fixture.peers.at(-1);
    return peer?.channel?.readyState === 'open' && peer.stream && fixture.streamsOpened === fixture.streamsClosed + 1;
  });
  await page.getByText('Ready to talk', { exact: true }).waitFor();
}

/** Keep the release request inside the interception boundary before closing the page. */
async function endLiveCall(page) {
  const release = page.waitForResponse(response => response.url().endsWith('/api/realtime/session/end'));
  await page.locator('header').getByRole('button', { name: 'Stop tutor', exact: true }).click();
  assert.equal((await release).status(), 200);
  await page.getByRole('button', { name: 'Start tutor', exact: true }).waitFor();
  const state = await inspectTransport(page);
  assert.equal(state.streamsClosed, state.streamsOpened);
  assert.ok(state.peers.every(peer => peer.closed) && state.tracks.every(track => track.stopped));
}

module.exports = { installBrowserTransport, inspectTransport, assessSpeech, readyLiveCall, endLiveCall };
