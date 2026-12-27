import { assessmentStream, liveStarted } from './helpers/live-broker';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRealtimeVoiceAdapter, type RealtimeDependencies } from '../src/voice/realtime';
import type { AttemptRef, VoiceEvent } from '../src/contracts';
import { verbContext } from './helpers/assessment-fixtures';
import { checkVoiceAvailability, createSessionRuntime } from '../src/app/session-runtime';
import { createSessionLifecycle } from '../src/app/session-lifecycle';

function fixture() {
  const assessment = assessmentStream();
  const events: VoiceEvent[] = [];
  const track = Object.assign(new EventTarget(), { readyState: 'live', enabled: true, stops: 0, stop() { this.stops++; } });
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
  const channel = { readyState: 'open', onopen: null as (() => void) | null, onclose: null as (() => void) | null,
    onerror: null as (() => void) | null, onmessage: null as ((event: { data: string }) => void) | null, sent: [] as string[], closes: 0,
    send(value: string) { this.sent.push(value); }, close() { this.closes++; this.onclose?.(); } };
  const peer = { ontrack: null, onconnectionstatechange: null as (() => void) | null, connectionState: 'connected', closes: 0,
    addTrack() {}, createDataChannel: () => channel, createOffer: async () => ({ type: 'offer', sdp: 'v=0\r\noffer' }),
    setLocalDescription: async () => {}, setRemoteDescription: async () => { channel.onopen?.(); channel.onmessage?.({ data: liveStarted }); }, close() { this.closes++; } };
  const audio = { muted: true, autoplay: false, srcObject: null, pauses: 0, play: async () => {}, pause() { this.pauses++; } };
  let calls = 0; let releases = 0;
  const dependencies: RealtimeDependencies = {
    getUserMedia: async () => stream, createPeer: () => peer as unknown as RTCPeerConnection,
    createAudio: () => audio as unknown as HTMLAudioElement, origin: 'http://127.0.0.1:5174',
    fetch: async (url, init) => {
      const response = assessment.handle(url, init);
      if (response) return response;
      if (url === 'http://127.0.0.1:5174/api/realtime/session/end') {
        releases++;
        assert.deepEqual(JSON.parse(String(init?.body)), { releaseToken: 'fixture-release-token-00000000000000' });
        assert.equal(init?.keepalive, true);
        return Response.json({ ended: true });
      }
      calls++; assert.equal(url, 'http://127.0.0.1:5174/api/realtime/session');
      assert.equal(new Headers(init?.headers).has('Authorization'), false);
      return Response.json({ provider: 'live', sdp: 'v=0\r\nanswer', maxDurationSeconds: 600, releaseToken: 'fixture-release-token-00000000000000' });
    },
  };
  return { events, assessment, track, stream, channel, peer, audio, dependencies, calls: () => calls, releases: () => releases };
}

test('pre-negotiated SDP overlaps permission and waits for microphone attachment and allocation before dispatch', async t => {
  const f = fixture();
  const segment = { sessionId: 's1', segmentId: 'seg', connectionEpoch: 1 };
  let permit!: (stream: MediaStream) => void, attach!: () => void, allocate!: (input: typeof segment) => void;
  let offerReady = false, channelReady = false;
  const requests: unknown[] = [];
  const request = f.dependencies.fetch;
  f.dependencies.fetch = async (url, init) => {
    if (String(url).endsWith('/session')) requests.push(JSON.parse(String(init?.body)));
    return request(url, init);
  };
  f.dependencies.getUserMedia = () => new Promise(resolve => { permit = resolve; });
  Object.assign(f.peer, {
    addTransceiver(kind: string, init: RTCRtpTransceiverInit) {
      assert.equal(kind, 'audio'); assert.equal(init.direction, 'sendrecv');
      return { sender: { replaceTrack(track: MediaStreamTrack) {
        assert.equal(track, f.track);
        return new Promise<void>(resolve => { attach = resolve; });
      } } };
    },
    addTrack: assert.fail,
    createDataChannel(label: string, init: RTCDataChannelInit) {
      assert.equal(label, 'oai-events'); assert.deepEqual(init, { negotiated: true, id: 4 });
      channelReady = true; return Object.assign(f.channel, init);
    },
    async setLocalDescription() { assert.ok(channelReady); offerReady = true; },
    async setRemoteDescription() {
      assert.equal(f.channel.sent.length, 0);
      f.channel.onmessage!({ data: liveStarted });
    },
  });
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies, negotiatedChannel: () => true });
  t.after(() => adapter.disconnect());
  adapter.setContext(verbContext());
  const start = adapter.connect({ sessionId: 's1', signal: new AbortController().signal,
    segment: new Promise<typeof segment>(resolve => { allocate = resolve; }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(offerReady); assert.equal(f.calls(), 0);
  permit(f.stream); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls(), 0);
  attach(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls(), 0);
  allocate(segment); await start;
  assert.deepEqual(requests, [{ sdp: 'v=0\r\noffer', dcid: 4, segment }]);
  assert.deepEqual(f.channel.sent.map(line => JSON.parse(line).type), ['session.thinking.append']);
});

test('older brokers and peers use one standard call without a pre-negotiated ID', async () => {
  for (const dcid of [undefined, '4', 5, 4]) {
    const f = fixture();
    const abort = new AbortController();
    let advertised = false, tried = false, added = false;
    await checkVoiceAvailability(abort.signal, async () => Response.json({ enabled: true, dcid }), ok => { advertised = ok; });
    assert.equal(advertised, dcid === 4);
    Object.assign(f.peer, {
      addTransceiver() { throw new TypeError('Unsupported'); },
      addTrack() { added = true; },
      createDataChannel(_label: string, options?: RTCDataChannelInit) {
        if (options) { tried = true; throw new TypeError('Unsupported'); }
        return f.channel;
      },
    });
    const request = f.dependencies.fetch;
    f.dependencies.fetch = async (url, init) => {
      if (String(url).endsWith('/session')) assert.deepEqual(JSON.parse(String(init?.body)), { sdp: 'v=0\r\noffer' });
      return request(url, init);
    };
    const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies, negotiatedChannel: () => advertised });
    try {
      await adapter.connect({ sessionId: 's1', signal: abort.signal });
      assert.equal(tried, advertised); assert.equal(f.calls(), 1); assert.ok(added);
    } finally { adapter.disconnect(); }
  }
});

test('a cancelled or failed early offer releases a late microphone without contacting the broker', async () => {
  for (const cancel of [true, false]) {
    const f = fixture();
    const abort = new AbortController();
    let permit!: (stream: MediaStream) => void;
    f.dependencies.getUserMedia = () => new Promise(resolve => { permit = resolve; });
    Object.assign(f.peer, { addTransceiver: () => ({ sender: { replaceTrack: assert.fail } }) });
    if (!cancel) f.peer.createOffer = async () => { throw new Error('Rejected offer'); };
    const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies, negotiatedChannel: () => true });
    const rejected = assert.rejects(adapter.connect({ sessionId: 's1', signal: abort.signal }));
    await new Promise(resolve => setImmediate(resolve));
    if (cancel) abort.abort();
    assert.equal(f.peer.closes, 1);
    permit(f.stream); await rejected; await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.track.stops, 1); assert.equal(f.calls(), 0);
  }
});

test('a microphone that fails to attach to the prepared sender cannot open a silent paid session', async () => {
  const f = fixture();
  Object.assign(f.peer, { addTransceiver: () => ({ sender: {
    async replaceTrack() { throw new Error('Unsupported microphone'); },
  } }) });
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies, negotiatedChannel: () => true });
  await assert.rejects(adapter.connect({ sessionId: 's1', signal: new AbortController().signal }), /Unsupported microphone/);
  assert.equal(f.calls(), 0); assert.equal(f.track.stops, 1);
  assert.equal(f.channel.closes, 1); assert.equal(f.peer.closes, 1);
});

for (const outcome of ['ready', 'denied', 'stop', 'rejected', 'stale'] as const) {
  test(`authenticated startup prepares local WebRTC during allocation but gates the broker: ${outcome}`, async t => {
    const f = fixture();
    const session = { sessionId: 's1', mode: 'verb-visible' as const, status: 'open' as const, revision: 1 };
    const segment = { sessionId: 's1', segmentId: 'segment', connectionEpoch: 1 };
    let finish!: () => void;
    let allocated = 0, stopped = 0, offers = 0, current = true;
    let posted: unknown;
    const fetcher = f.dependencies.fetch;
    f.dependencies.fetch = async (url, init) => {
      if (String(url).endsWith('/session')) posted = JSON.parse(String(init?.body)).segment;
      return fetcher(url, init);
    };
    const offer = f.peer.createOffer;
    f.peer.createOffer = () => { offers++; return offer(); };
    if (outcome === 'denied') f.dependencies.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
    const runtime = createSessionRuntime(createRealtimeVoiceAdapter({ dependencies: f.dependencies }), session.sessionId);
    const lifecycle = createSessionLifecycle(runtime, {
      sessions: {
        async read() { return session; },
        async startCall() {
          allocated++;
          await new Promise<void>(resolve => { finish = resolve; });
          if (outcome === 'rejected') throw new Error('Rejected');
          return { session, segment };
        },
        async stopCall(input) { assert.deepEqual(input.segment, segment); stopped++; return session; },
        async confirmClose() { throw new Error('Unexpected close'); },
        async create() { throw new Error('Unexpected session'); }, async readClose() { return null; },
      },
      progress: { async flush() { throw new Error('Unexpected flush'); } },
      operationId: () => 'operation', isCurrent: () => current, freezeWrites() {}, releasePreparation() {}, navigate() {},
    }, { prepareConnection: async () => {} });
    t.after(() => lifecycle.dispose());
    const start = lifecycle.start();
    assert.equal(lifecycle.start(), start);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(allocated, 1); assert.equal(offers, outcome === 'denied' ? 0 : 1);
    assert.equal(f.calls(), 0);
    if (outcome === 'stop') { void lifecycle.stop(); assert.equal(f.track.stops, 1); }
    if (outcome === 'stale') current = false;
    finish(); await start;
    assert.equal(f.calls(), outcome === 'ready' ? 1 : 0);
    assert.equal(stopped, outcome === 'denied' || outcome === 'stop' ? 1 : 0);
    if (outcome === 'ready') {
      assert.deepEqual(posted, segment); assert.equal(runtime.getSnapshot().state, 'ready');
      await lifecycle.stop();
    }
    if (outcome === 'rejected') assert.match(lifecycle.getSnapshot().error, /needs checking/);
    assert.equal(f.track.stops, outcome === 'denied' ? 0 : 1);
  });
}
test('typed spelling works before voice starts and after it stops without microphone or provider activity', async () => {
  const f = fixture(); let media = 0;
  f.dependencies.getUserMedia = async () => { media++; return f.stream; };
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  const context = verbContext(); adapter.setContext(context); adapter.subscribe(event => f.events.push(event));
  const ref: AttemptRef = { ...context, obligation: 'spelling:past', attemptId: 'typed-1', revision: 1 };
  await adapter.submit({ ...context, inputId: 'typed-1', kind: 'typed', text: 'bought', attempts: [ref] });
  assert.equal(media, 0); assert.equal(f.calls(), 0);
  const first = f.events.find(event => event.type === 'assessment')!;
  assert.equal(first.batch.results[0]?.status, 'accepted');
  assert.deepEqual(first.batch.results[0]?.source, { kind: 'typed', inputId: 'typed-1' });
  await adapter.connect({ sessionId: context.sessionId, signal: new AbortController().signal });
  adapter.disconnect();
  await adapter.submit({ ...context, inputId: 'typed-2', kind: 'typed', text: 'buyed', attempts: [{ ...ref, attemptId: 'typed-2', revision: 2 }] });
  assert.equal(f.events.filter(event => event.type === 'assessment').at(-1)?.batch.results[0]?.status, 'incorrect');
  assert.equal(media, 1); assert.equal(f.calls(), 1); assert.ok(f.channel.sent.every(raw => JSON.parse(raw).type === 'session.thinking.append'));
  assert.equal(f.events.some(event => event.type === 'error'), false);
});
test('offline typing rejects stale exercise identities and cannot certify oral obligations', async () => {
  const f = fixture(); const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  const context = verbContext(); adapter.setContext(context); adapter.subscribe(event => f.events.push(event));
  const ref: AttemptRef = { ...context, obligation: 'pronunciation:base', attemptId: 'typed-1', revision: 1 };
  await adapter.submit({ ...context, generation: 0, inputId: 'stale-input', kind: 'typed', text: 'buy', attempts: [ref] });
  await adapter.submit({ ...context, inputId: 'stale-ref', kind: 'typed', text: 'buy', attempts: [{ ...ref, generation: 0 }] });
  assert.equal(f.events.length, 0);
  await adapter.submit({ ...context, inputId: 'typed-oral', kind: 'typed', text: 'buy', attempts: [ref] });
  assert.equal(f.events.find(event => event.type === 'assessment')?.batch.results[0]?.status, 'uncertain');
  assert.equal(f.calls(), 0);
});
test('real adapter with mocked transport owns microphone mute and releases every resource once', async () => {
  const f = fixture(); const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  adapter.subscribe(event => f.events.push(event)); const abort = new AbortController();
  await adapter.connect({ sessionId: 's1', signal: abort.signal });
  assert.equal(f.calls(), 1); assert.ok(f.events.some(event => event.type === 'state' && event.state === 'ready'));
  adapter.setMuted(true); assert.equal(f.track.enabled, false);
  adapter.setMuted(false); assert.equal(f.track.enabled, true);
  abort.abort(); adapter.disconnect();
  assert.equal(f.track.stops, 1); assert.equal(f.peer.closes, 1); assert.equal(f.channel.closes, 1);
  assert.equal(f.audio.muted, true); assert.equal(f.audio.pauses, 1);
  assert.equal(f.releases(), 1);
});
test('a missing or already ended microphone never creates a paid call', async () => {
  for (const missing of [true, false]) {
    const f = fixture();
    if (missing) f.stream.getAudioTracks = () => [];
    else f.track.readyState = 'ended';
    const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
    adapter.subscribe(event => f.events.push(event));
    try {
      await assert.rejects(adapter.connect({ sessionId: 's1', signal: new AbortController().signal }), /microphone/i);
      assert.equal(f.calls(), 0);
      assert.equal(f.track.stops, 1);
      assert.ok(f.events.some(event => event.type === 'error' && event.code === 'permission'));
    } finally { adapter.disconnect(); }
  }
});

test('losing the microphone during allocation cancels the offer before broker dispatch', async t => {
  const f = fixture();
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  t.after(() => adapter.disconnect());
  adapter.subscribe(event => f.events.push(event));
  const segment = { sessionId: 's1', segmentId: 'seg', connectionEpoch: 1 };
  let allocate!: (value: typeof segment) => void;
  const start = adapter.connect({ sessionId: segment.sessionId, signal: new AbortController().signal,
    segment: new Promise<typeof segment>(resolve => { allocate = resolve; }) });
  await new Promise(resolve => setImmediate(resolve));
  f.track.dispatchEvent(new Event('ended'));
  allocate(segment);
  await assert.rejects(start);
  assert.equal(f.calls(), 0);
  assert.equal(f.track.stops, 1);
  assert.equal(f.peer.closes, 1);
  assert.ok(!f.events.some(event => event.type === 'state' && event.state === 'ready'));
});

test('permanent microphone loss releases once, including while muted, and cannot stop a later call', async t => {
  const first = fixture(), second = fixture();
  const adapter = createRealtimeVoiceAdapter({ dependencies: {
    ...first.dependencies, getUserMedia: async () => first.calls() ? second.stream : first.stream,
  } });
  t.after(() => adapter.disconnect());
  adapter.subscribe(event => first.events.push(event));
  const connect = () => adapter.connect({ sessionId: 's1', signal: new AbortController().signal });
  await connect();
  adapter.setMuted(true);
  first.track.dispatchEvent(new Event('mute'));
  assert.equal(first.releases(), 0);
  first.track.dispatchEvent(new Event('ended'));
  assert.equal(first.releases(), 1);
  assert.equal(first.peer.closes, 1);
  assert.equal(first.audio.muted, true);
  assert.equal(first.events.filter(event => event.type === 'error' && event.code === 'permission').length, 1);
  assert.ok(first.events.some(event => event.type === 'state' && event.state === 'error'));
  await connect();
  first.track.dispatchEvent(new Event('ended'));
  assert.equal(first.releases(), 1);
  assert.equal(second.track.stops, 0);
  adapter.disconnect();
  assert.equal(first.releases(), 2);
});

test('a delayed playback denial from an interrupted reply cannot disconnect a newer reply', async t => {
  const f = fixture();
  const failed: (() => void)[] = [];
  f.audio.play = () => new Promise<void>((_, reject) => failed.push(() => reject(new Error('Deferred denial'))));
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  t.after(() => adapter.disconnect());
  adapter.setContext(verbContext());
  await adapter.connect({ sessionId: 's1', signal: new AbortController().signal });
  const receive = (message: object) => f.channel.onmessage!({ data: JSON.stringify(message) });
  let at = 0;
  for (const id of ['first', 'second']) {
    await adapter.askQuestion!({ ...verbContext(), requestId: id, text: 'Help?' });
    const request = { request_id: f.assessment.requests.at(-1)!.requestId };
    await f.assessment.receive({ type: 'response.done', response: { id: `answer-${id}`, metadata: request, status: 'completed', output: [
      { type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({ requestId: request.request_id, text: 'Pensá en la acción.' }) },
    ] } });
    receive({ type: 'session.output_transcript.delta', start_ms: at, end_ms: at += 100, delta: 'Pensá en la acción.' });
    if (id === 'first') adapter.interrupt();
  }
  failed[0]!(); await Promise.resolve();
  assert.equal(f.audio.muted, false); assert.equal(f.peer.closes, 0);
  failed[1]!(); await Promise.resolve();
  assert.equal(f.audio.muted, true); assert.equal(f.peer.closes, 1);
});
test('a microphone result arriving after abort is stopped before any network call', async () => {
  const f = fixture(); let resolve!: (stream: MediaStream) => void;
  f.dependencies.getUserMedia = () => new Promise(r => { resolve = r; });
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies }); const abort = new AbortController();
  const connection = adapter.connect({ sessionId: 's1', signal: abort.signal });
  await Promise.resolve();
  abort.abort(); resolve(f.stream);
  await assert.rejects(connection, { name: 'AbortError' });
  assert.equal(f.track.stops, 1); assert.equal(f.calls(), 0);
});
test('permission denial and a disabled broker leave no active media', async () => {
  const denied = fixture(); denied.dependencies.getUserMedia = async () => { throw new DOMException('Fixture denial', 'NotAllowedError'); };
  const adapter = createRealtimeVoiceAdapter({ dependencies: denied.dependencies }); adapter.subscribe(event => denied.events.push(event));
  await assert.rejects(adapter.connect({ sessionId: 's1', signal: new AbortController().signal }));
  assert.equal(denied.calls(), 0); assert.ok(denied.events.some(event => event.type === 'error' && event.code === 'permission'));
  const disabled = fixture(); disabled.dependencies.fetch = async () => new Response('{}', { status: 503 });
  const second = createRealtimeVoiceAdapter({ dependencies: disabled.dependencies });
  await assert.rejects(second.connect({ sessionId: 's2', signal: new AbortController().signal }));
  assert.equal(disabled.track.stops, 1); assert.equal(disabled.peer.closes, 1);
});
test('broker startup failures retain safe actionable errors without exposing response contents', async () => {
  const cases = [
    [401, /sign in again/i], [403, /account.*access/i], [409, /lesson.*changed/i],
    [429, /another.*call/i], [503, /unavailable/i], [502, /voice service/i],
  ] as const;
  for (const [status, message] of cases) {
    const f = fixture();
    f.dependencies.fetch = async () => Response.json({ error: 'PRIVATE_PROVIDER_RESPONSE' }, { status });
    const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
    adapter.subscribe(event => f.events.push(event));
    await assert.rejects(adapter.connect({ sessionId: `failure-${status}`, signal: new AbortController().signal }), message);
    const error = f.events.find(event => event.type === 'error');
    assert.ok(error); assert.match(error.message, message);
    assert.doesNotMatch(error.message, /PRIVATE_PROVIDER_RESPONSE/);
    assert.equal(f.track.stops, 1); assert.equal(f.peer.closes, 1);
  }
});
test('provider startup diagnostics distinguish service failures from learner sign-in and release media without retrying', async () => {
  for (const [failure, expected] of [
    [{ category: 'authentication', status: 401 }, /service.*authenticate.*administrator/i],
    [{ category: 'permission', status: 403 }, /provider access/i],
    [{ category: 'quota', status: 429 }, /usage allowance/i],
    [{ category: 'credits-exhausted', status: 429 }, /no API credit/i],
    [{ category: 'project-spend-limit', status: 429 }, /project spending limit/i],
    [{ category: 'organization-spend-limit', status: 429 }, /organization spending limit/i],
    [{ category: 'usage-limit', status: 429 }, /provider usage limit/i],
    [{ category: 'rate-limit', status: 429 }, /limiting requests/i],
    [{ category: 'configuration', status: 400 }, /rejected the call configuration/i],
    [{ category: 'model-unavailable', status: 404 }, /model.*unavailable/i],
    [{ category: 'unavailable', status: 503 }, /provider.*temporarily unavailable/i],
  ] as const) {
    const f = fixture(); let requests = 0;
    f.dependencies.fetch = async () => { requests++; return Response.json({ error: 'PRIVATE_PROVIDER_RESPONSE', failure }, { status: 502 }); };
    const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
    adapter.subscribe(event => f.events.push(event));
    await assert.rejects(adapter.connect({ sessionId: 'provider-failure', signal: new AbortController().signal }), expected);
    assert.match(f.events.find(event => event.type === 'error')!.message, expected);
    assert.doesNotMatch(JSON.stringify(f.events), /PRIVATE_PROVIDER_RESPONSE|Sign in again/i);
    assert.equal(f.events.some(event => event.type === 'assessment'), false);
    assert.equal(f.events.some(event => event.type === 'state' && event.state === 'ready'), false);
    assert.equal(f.track.stops, 1); assert.equal(f.peer.closes, 1); assert.equal(f.channel.closes, 1);
    assert.equal(requests, 1);
  }
});
test('untrusted diagnostic text and mismatched categories cannot replace static voice errors', async () => {
  for (const failure of [
    { category: 'PRIVATE_PROVIDER_RESPONSE', status: 429 }, { category: 'quota', status: 401 },
    { category: 'quota', status: 429, message: 'PRIVATE_PROVIDER_RESPONSE' },
  ]) {
    const f = fixture();
    f.dependencies.fetch = async () => Response.json({ error: 'PRIVATE_PROVIDER_RESPONSE', failure }, { status: 502 });
    const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
    adapter.subscribe(event => f.events.push(event));
    await assert.rejects(adapter.connect({ sessionId: 'invalid-failure', signal: new AbortController().signal }), /voice service could not start/i);
    assert.doesNotMatch(JSON.stringify(f.events), /PRIVATE_PROVIDER_RESPONSE/);
    assert.equal(f.track.stops, 1);
  }
});
test('cancelling during diagnostic parsing cannot revive the failed call or emit a late error', async () => {
  const f = fixture(); let beginRead!: () => void; let finishRead!: () => void;
  const reading = new Promise<void>(resolve => { beginRead = resolve; });
  f.dependencies.fetch = async () => new Response(new ReadableStream<Uint8Array>({ pull(controller) {
    beginRead(); return new Promise<void>(resolve => { finishRead = () => {
      controller.enqueue(new TextEncoder().encode(JSON.stringify({ failure: { category: 'quota', status: 429 } })));
      controller.close(); resolve();
    }; });
  } }), { status: 502 });
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  adapter.subscribe(event => f.events.push(event));
  const abort = new AbortController();
  const connection = adapter.connect({ sessionId: 'cancel-diagnostic', signal: abort.signal });
  const rejected = assert.rejects(connection);
  await reading; abort.abort(); finishRead(); await rejected;
  assert.equal(f.events.some(event => event.type === 'error'), false);
  assert.equal(f.events.some(event => event.type === 'state' && event.state === 'ready'), false);
  assert.equal(f.track.stops, 1); assert.equal(f.peer.closes, 1);
});
test('SDP preparation and broker exchange do not consume the data channel connection timeout', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  let offerReady!: () => void; let requestReady!: () => void;
  let finishOffer!: (offer: { type: string; sdp: string }) => void; let finishRequest!: (response: Response) => void;
  const preparing = new Promise<void>(resolve => { offerReady = resolve; });
  const requesting = new Promise<void>(resolve => { requestReady = resolve; });
  f.peer.createOffer = () => { offerReady(); return new Promise(resolve => { finishOffer = resolve; }); };
  const fetcher = f.dependencies.fetch;
  f.dependencies.fetch = (url, init) => {
    if (!String(url).endsWith('/session')) return fetcher(url, init);
    requestReady(); return new Promise(resolve => { finishRequest = resolve; });
  };
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  t.after(() => adapter.disconnect());
  const connection = adapter.connect({ sessionId: 'delayed-negotiation', signal: new AbortController().signal });
  await preparing; t.mock.timers.tick(10000);
  finishOffer({ type: 'offer', sdp: 'v=0\r\noffer' });
  await requesting; t.mock.timers.tick(6000);
  finishRequest(Response.json({ provider: 'live', sdp: 'v=0\r\nanswer', maxDurationSeconds: 600, releaseToken: 'fixture-release-token-00000000000000' }));
  await connection;
  assert.equal(f.track.stops, 0); assert.equal(f.peer.closes, 0);
});
test('a data channel lost during offer preparation cancels before the paid request', async t => {
  const f = fixture();
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  t.after(() => adapter.disconnect());
  adapter.subscribe(event => f.events.push(event));
  f.peer.setLocalDescription = async () => { f.channel.onerror?.(); };
  await assert.rejects(adapter.connect({ sessionId: 'early-error', signal: new AbortController().signal }));
  assert.equal(f.calls(), 0);
  assert.equal(f.track.stops, 1);
  assert.equal(f.peer.closes, 1);
  assert.equal(f.events.filter(event => event.type === 'error').length, 1);
});

test('a channel closed immediately after opening cannot mark the call ready', async t => {
  const f = fixture();
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  t.after(() => adapter.disconnect());
  adapter.subscribe(event => f.events.push(event));
  f.peer.setRemoteDescription = async () => { f.channel.onopen?.(); f.channel.onclose?.(); };
  await assert.rejects(adapter.connect({ sessionId: 'closed-at-open', signal: new AbortController().signal }));
  assert.equal(f.calls(), 1);
  assert.equal(f.releases(), 1);
  assert.equal(f.track.stops, 1);
  assert.equal(f.events.filter(event => event.type === 'error').length, 1);
  assert.ok(!f.events.some(event => event.type === 'state' && event.state === 'ready'));
});

test('a data channel that never opens still times out and releases the created call', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture(); let remoteReady!: () => void;
  const answered = new Promise<void>(resolve => { remoteReady = resolve; });
  f.peer.setRemoteDescription = async () => { remoteReady(); };
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  adapter.subscribe(event => f.events.push(event));
  const connection = adapter.connect({ sessionId: 'channel-timeout', signal: new AbortController().signal });
  const rejected = assert.rejects(connection, /connection timed out/i);
  await answered; await Promise.resolve();
  t.mock.timers.tick(15000);
  await rejected;
  assert.equal(f.track.stops, 1); assert.equal(f.peer.closes, 1); assert.equal(f.releases(), 1);
  assert.ok(f.events.some(event => event.type === 'error' && /connection timed out/i.test(event.message)));
});
test('a late broker answer after cancellation is released without reconnecting media', async () => {
  const f = fixture(); let requestReady!: () => void; let finishRequest!: (response: Response) => void; let remoteDescriptions = 0;
  const requesting = new Promise<void>(resolve => { requestReady = resolve; });
  const fetcher = f.dependencies.fetch;
  f.dependencies.fetch = (url, init) => {
    if (!String(url).endsWith('/session')) return fetcher(url, init);
    requestReady(); return new Promise(resolve => { finishRequest = resolve; });
  };
  f.peer.setRemoteDescription = async () => { remoteDescriptions++; f.channel.onopen?.(); };
  const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  adapter.subscribe(event => f.events.push(event));
  const abort = new AbortController();
  const connection = adapter.connect({ sessionId: 'cancelled-negotiation', signal: abort.signal });
  await requesting; abort.abort();
  finishRequest(Response.json({ provider: 'live', sdp: 'v=0\r\nanswer', maxDurationSeconds: 600, releaseToken: 'fixture-release-token-00000000000000' }));
  await assert.rejects(connection, { name: 'AbortError' });
  assert.equal(f.track.stops, 1); assert.equal(f.peer.closes, 1); assert.equal(f.releases(), 1); assert.equal(remoteDescriptions, 0);
  assert.equal(f.events.some(event => event.type === 'state' && event.state === 'ready'), false);
});
test('cross-origin session endpoints fail before microphone permission or credentials', async () => {
  const f = fixture(); let media = 0;
  f.dependencies.getUserMedia = async () => { media++; return f.stream; };
  const adapter = createRealtimeVoiceAdapter({ sessionEndpoint: 'https://foreign.invalid/session', dependencies: f.dependencies });
  await assert.rejects(adapter.connect({ sessionId: 's1', signal: new AbortController().signal }));
  assert.equal(media, 0); assert.equal(f.calls(), 0);
});
test('a failed peer cleans media and does not reconnect or retry a paid session', async () => {
  const f = fixture(); const adapter = createRealtimeVoiceAdapter({ dependencies: f.dependencies });
  adapter.subscribe(event => f.events.push(event));
  await adapter.connect({ sessionId: 's1', signal: new AbortController().signal });
  f.peer.connectionState = 'failed'; f.peer.onconnectionstatechange?.();
  assert.equal(f.track.stops, 1); assert.equal(f.calls(), 1);
  assert.ok(f.events.some(event => event.type === 'state' && event.state === 'error'));
});

test('a new adapter waits for the previous call release before acquiring another microphone', async () => {
  const first = fixture(); const second = fixture(); let release!: () => void; let media = 0;
  const fetcher = first.dependencies.fetch;
  first.dependencies.fetch = async (url, init) => {
    if (String(url).endsWith('/end')) await new Promise<void>(resolve => { release = resolve; });
    return fetcher(url, init);
  };
  second.dependencies.getUserMedia = async () => { media++; return second.stream; };
  const oldAdapter = createRealtimeVoiceAdapter({ dependencies: first.dependencies });
  await oldAdapter.connect({ sessionId: 'first', signal: new AbortController().signal }); oldAdapter.disconnect();
  const nextAdapter = createRealtimeVoiceAdapter({ dependencies: second.dependencies });
  const next = nextAdapter.connect({ sessionId: 'second', signal: new AbortController().signal });
  await Promise.resolve(); assert.equal(media, 0); assert.equal(second.calls(), 0);
  release(); await next;
  assert.equal(media, 1); assert.equal(second.calls(), 1); assert.equal(first.releases(), 1); nextAdapter.disconnect();
});

test('a failed release blocks a new call and explicit retry closes the previous session first', async () => {
  const first = fixture(); let canRelease = false;
  const fetcher = first.dependencies.fetch;
  first.dependencies.fetch = async (url, init) => String(url).endsWith('/end') && !canRelease
    ? new Response('{}', { status: 502 }) : fetcher(url, init);
  const adapter = createRealtimeVoiceAdapter({ dependencies: first.dependencies });
  adapter.subscribe(event => first.events.push(event));
  await adapter.connect({ sessionId: 's1', signal: new AbortController().signal }); adapter.disconnect();
  await assert.rejects(adapter.connect({ sessionId: 's1', signal: new AbortController().signal }), /previous call/);
  assert.equal(first.calls(), 1);
  assert.ok(first.events.some(event => event.type === 'error' && /previous call/.test(event.message)));
  canRelease = true;
  await adapter.connect({ sessionId: 's1', signal: new AbortController().signal });
  assert.equal(first.calls(), 2); adapter.disconnect();
});
