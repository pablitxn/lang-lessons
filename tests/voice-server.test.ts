import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import { createRealtimeServer, readBrokerConfig, type BrokerConfig } from '../server/realtime';
import type { BrokerAuthority } from '../server/broker/authority';
import { RepositoryError } from '../server/data/database';
import type { ProviderCapture } from '../server/provider-capture';
import type { CallSegmentRef } from '../src/contracts';

const origin = 'http://127.0.0.1:5174';
const config: BrokerConfig = { enabled: true, apiKey: 'injected-test-secret', model: 'fixture-model', allowedOrigins: [origin], maxDurationSeconds: 600 };
const answer = () => new Response('v=0\r\nfixture-answer', { headers: { Location: '/v1/realtime/calls/rtc_fixture' } });
async function broker(t: TestContext, configuration = config, fetcher: typeof fetch = async () => answer(), authority?: BrokerAuthority, capture?: ProviderCapture) {
  const server = createRealtimeServer(configuration, fetcher, undefined, undefined, authority, capture);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (body: unknown = { sdp: 'v=0\r\nfixture-offer' }, headers: Record<string, string> = {}) => fetch(`${url}/api/realtime/session`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  const end = (releaseToken: string, headers: Record<string, string> = {}) => fetch(`${url}/api/realtime/session/end`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ releaseToken }),
  });
  return { url, post, end, server };
}
test('broker stays disabled by default and status never exposes a secret', async t => {
  let calls = 0;
  const b = await broker(t, readBrokerConfig({ OPENAI_API_KEY: 'injected-test-secret' }), async () => { calls++; throw Error('unexpected'); });
  const status = await fetch(`${b.url}/api/realtime/status`);
  assert.equal(status.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await status.json(), { enabled: false, reason: 'disabled', maxDurationSeconds: 600 });
  assert.equal((await b.post()).status, 503);
  assert.equal(calls, 0);
});
test('the broker routes written hints while voice is disabled using the configured text model', async t => {
  const configuration = readBrokerConfig({ OPENAI_API_KEY: 'injected-test-secret', OPENAI_HINT_MODEL: 'fixture-hint-model' });
  assert.equal(configuration.enabled, false);
  let calls = 0;
  const b = await broker(t, configuration, async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer injected-test-secret');
    const sent = JSON.parse(String(init?.body));
    assert.equal(sent.model, 'fixture-hint-model');
    assert.equal(sent.store, false);
    return Response.json({ status: 'completed', output: [{ type: 'message', role: 'assistant',
      content: [{ type: 'output_text', text: JSON.stringify({ status: 'needs-revision', tense: null, grammar: '', hint: '', issues: [{ text: 'buy', hint: 'Revisa la concordancia del verbo con quien realiza la acción.' }] }) }] }] });
  });
  assert.equal((await b.post()).status, 503);
  assert.equal(calls, 0);
  const response = await fetch(`${b.url}/api/realtime/sentence-hint`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ helpEnabled: true, sentenceId: 'sentence-ps-bread', draft: 'He buy bread every morning.' }),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const output = await response.text();
  assert.deepEqual(JSON.parse(output), { status: 'needs-revision', tense: null, grammar: '', hint: '', issues: [{ text: 'buy', hint: 'Revisa la concordancia del verbo con quien realiza la acción.' }] });
  assert.doesNotMatch(output, /injected-test-secret|fixture-hint-model|Authorization/);
  assert.equal(calls, 1);
});
test('the broker rejects a hostile Host before dispatching written hints', async t => {
  let calls = 0;
  const b = await broker(t, { ...config, enabled: false }, async () => { calls++; throw new Error('injected-test-secret'); });
  const output = await new Promise<{ status: number | undefined; text: string }>((resolve, reject) => {
    const req = request(`${b.url}/api/realtime/sentence-hint`, { method: 'POST',
      headers: { Host: 'foreign.invalid', Origin: origin, 'Content-Type': 'application/json' } }, response => {
      let text = ''; response.setEncoding('utf8'); response.on('data', chunk => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, text }));
    });
    req.on('error', reject);
    req.end(JSON.stringify({ helpEnabled: true, sentenceId: 'sentence-ps-bread', draft: 'He buy bread every morning.' }));
  });
  assert.equal(output.status, 403); assert.equal(calls, 0);
  assert.doesNotMatch(output.text, /injected-test-secret|He buy|provider/);
});
test('the broker supplies the default text model and redacts hint provider failures', async t => {
  let calls = 0;
  const b = await broker(t, { ...config, enabled: false }, async (url, init) => {
    calls++; assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(JSON.parse(String(init?.body)).model, 'gpt-6-luna');
    throw new Error('injected-test-secret private provider details');
  });
  const response = await fetch(`${b.url}/api/realtime/sentence-hint`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ helpEnabled: true, sentenceId: 'sentence-ps-bread', draft: 'He buy bread every morning.' }),
  });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'Sentence help is unavailable. Please try again.', reason: 'provider-unavailable' });
  assert.equal(calls, 1);
});
test('readiness distinguishes local opt-in from missing credentials without contacting the provider', async t => {
  let calls = 0;
  for (const [environment, reason] of [
    [{}, 'disabled'],
    [{ ALLOW_PAID_VOICE: '1' }, 'missing-credentials'],
    [{ ALLOW_PAID_VOICE: '1', OPENAI_API_KEY: 'injected-test-secret' }, 'ready'],
  ] as const) {
    const b = await broker(t, readBrokerConfig(environment), async () => { calls++; throw Error('unexpected'); });
    const response = await fetch(`${b.url}/api/realtime/status`);
    assert.deepEqual(await response.json(), { enabled: reason === 'ready', reason, maxDurationSeconds: 600 });
  }
  assert.equal(calls, 0);
});
test('broker rejects hostile origins, hosts and malformed offers before upstream', async t => {
  let calls = 0;
  const b = await broker(t, config, async () => { calls++; throw Error('unexpected'); });
  for (const headers of [{ Origin: 'https://foreign.invalid' }, { Host: 'foreign.invalid' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    // Native fetch rewrites Host/Sec-Fetch-*; exercise the actual HTTP boundary.
    const status = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(`${b.url}/api/realtime/session`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers } }, response => {
        response.resume(); response.on('end', () => resolve(response.statusCode));
      });
      req.on('error', reject); req.end(JSON.stringify({ sdp: 'v=0\r\nfixture-offer' }));
    });
    assert.equal(status, 403, JSON.stringify(headers));
  }
  assert.equal((await b.post({}, { 'Content-Type': 'text/plain' })).status, 415);
  for (const body of [{}, { sdp: 'invalid' }, { sdp: 'v=0\r\nvalid', key: 'extra' }]) assert.equal((await b.post(body)).status, 400);
  assert.equal((await b.post({ sdp: 'x'.repeat(70000) })).status, 413);
  assert.equal(calls, 0);
});
test('broker exchanges only server credentials and blocks a second active paid session', async t => {
  let calls = 0;
  const b = await broker(t, config, async (url, init) => {
    calls++; assert.equal(url, 'https://api.openai.com/v1/realtime/calls');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer injected-test-secret');
    const session = JSON.parse(String((init?.body as FormData).get('session')));
    assert.equal(session.model, 'fixture-model');
    assert.equal(session.audio.input.turn_detection.create_response, false);
    return answer();
  });
  const response = await b.post();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.sdp, 'v=0\r\nfixture-answer'); assert.equal(body.maxDurationSeconds, 600);
  assert.match(body.releaseToken, /^[A-Za-z0-9_-]{32,128}$/);
  assert.equal((await b.post()).status, 429); assert.equal(calls, 1);
});
test('broker redacts upstream failures and leases a successful but invalid exchange', async t => {
  const failed = await broker(t, config, async () => new Response('injected-test-secret provider-detail', { status: 401 }));
  const response = await failed.post();
  assert.equal(response.status, 502); assert.doesNotMatch(await response.text(), /secret|provider-detail/);
  const invalid = await broker(t, config, async () => new Response('invalid SDP'));
  assert.equal((await invalid.post()).status, 502); assert.equal((await invalid.post()).status, 429);
});

test('provider rejections keep broker authentication separate and expose only bounded startup categories', async t => {
  const cases = [
    [401, 'insufficient_quota', 'authentication'], [403, '', 'permission'],
    [429, 'insufficient_quota', 'quota'], [429, 'credit_balance_exhausted', 'credits-exhausted'],
    [429, 'project_spend_limit_exceeded', 'project-spend-limit'],
    [429, 'organization_spend_limit_exceeded', 'organization-spend-limit'],
    [429, 'organization_usage_limit_exceeded', 'usage-limit'], [429, 'rate_limit_exceeded', 'rate-limit'],
    [429, 'slow_down', 'rate-limit'], [429, '__proto__', 'rejected'], [429, 'unknown', 'rejected'],
    [400, '', 'configuration'], [422, '', 'configuration'],
    [404, 'model_not_found', 'model-unavailable'], [404, 'private-code', 'rejected'],
    [500, '', 'unavailable'], [503, '', 'unavailable'], [402, '', 'rejected'],
  ] as const;
  for (const [status, code, category] of cases) {
    let calls = 0;
    const b = await broker(t, config, async () => {
      calls++;
      return Response.json({ error: { code, message: 'injected-test-secret PRIVATE_PROVIDER_MESSAGE', request_id: 'PRIVATE_REQUEST_ID' } }, { status });
    });
    const response = await b.post();
    assert.equal(response.status, 502, `Provider ${status} must not become learner authentication or lease status`);
    const body = await response.json();
    assert.deepEqual(body, { error: 'The voice provider could not create a session.', failure: { category, status } });
    assert.doesNotMatch(JSON.stringify(body), /injected-test-secret|PRIVATE|releaseToken|sdp|private-code/);
    assert.equal(calls, 1, 'A rejection never retries provider startup automatically');
  }
});

test('legacy quota types are a fallback while specific provider codes keep their category', async t => {
  for (const [code, category] of [[null, 'quota'], ['unknown-code', 'quota'], ['credit_balance_exhausted', 'credits-exhausted']] as const) {
    const b = await broker(t, config, async () => Response.json({ error: { code, type: 'insufficient_quota', message: 'PRIVATE' } }, { status: 429 }));
    const response = await b.post();
    assert.equal(response.status, 502);
    assert.deepEqual((await response.json()).failure, { category, status: 429 });
  }
});

test('unusable rejection diagnostics cannot retain a rejected canonical receipt or retry a provider call', { timeout: 6000 }, async t => {
  let stalledCancelled = false;
  const unusable = [
    () => new Response('not JSON PRIVATE', { status: 429 }),
    () => new Response(JSON.stringify({ error: { code: 'insufficient_quota', message: 'PRIVATE'.repeat(1000) } }), { status: 429 }),
    () => new Response(new ReadableStream({ start(controller) { controller.error(new Error('PRIVATE_STREAM_FAILURE')); } }), { status: 429 }),
    () => new Response(new ReadableStream({ cancel() { stalledCancelled = true; } }), { status: 429 }),
  ];
  for (const makeResponse of unusable) {
    let calls = 0; let reservations = 0; let rejected = 0; let created = 0; let ended = 0;
    const authority: BrokerAuthority = {
      authenticate: async () => ({ userId: 'fixture-student' }),
      reserve: async (identity, segment, token) => { reservations++; return { identity, segment: segment as CallSegmentRef, tokenDigest: token }; },
      isEnded: async () => false, created: async () => { created++; }, ended: async () => { ended++; },
      rejected: async () => { rejected++; }, authorizeRelease: async () => { throw new Error('Unused fixture path'); },
    };
    const b = await broker(t, config, async () => ++calls === 1 ? makeResponse() : answer(), authority);
    const segment = { sessionId: 'fixture-session', segmentId: 'first-segment', connectionEpoch: 1 };
    const response = await b.post({ sdp: 'v=0\r\nfixture-offer', segment });
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: 'The voice provider could not create a session.', failure: { category: 'rejected', status: 429 } });
    assert.deepEqual({ calls, reservations, rejected, created, ended }, { calls: 1, reservations: 1, rejected: 1, created: 0, ended: 0 });
    const retry = await b.post({ sdp: 'v=0\r\nfixture-offer', segment: { ...segment, segmentId: 'second-segment', connectionEpoch: 2 } });
    assert.equal(retry.status, 200, 'Only a later explicit call creates a new provider request');
    assert.deepEqual({ calls, reservations, rejected, created, ended }, { calls: 2, reservations: 2, rejected: 1, created: 1, ended: 0 });
  }
  assert.equal(stalledCancelled, true, 'Diagnostic timeout cancels the unusable response stream');
});

test('release requires the matching token and a confirmed provider hangup before another call', async t => {
  let creations = 0; let hangups = 0;
  const b = await broker(t, config, async (url, init) => {
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer injected-test-secret');
    if (String(url).endsWith('/rtc_fixture/hangup')) { hangups++; return new Response(null, { status: 200 }); }
    creations++; return answer();
  });
  const first = await (await b.post()).json();
  assert.equal((await b.end('wrong-release-token-00000000000000')).status, 403);
  assert.equal((await b.end(first.releaseToken, { Origin: 'https://foreign.invalid' })).status, 403);
  assert.equal(hangups, 0); assert.equal((await b.post()).status, 429);
  assert.equal((await b.end(first.releaseToken)).status, 200); assert.equal(hangups, 1);
  assert.equal((await b.end(first.releaseToken)).status, 200); assert.equal(hangups, 1);
  const second = await (await b.post()).json();
  assert.notEqual(first.releaseToken, second.releaseToken);
  assert.equal((await b.end(first.releaseToken)).status, 403); assert.equal(hangups, 1);
  assert.equal((await b.end(second.releaseToken)).status, 200); assert.equal(hangups, 2); assert.equal(creations, 2);
});

test('an owned late release closes only its historical call while another learner holds the lease', { timeout: 5000 }, async t => {
  const receipts = new Map<string, Awaited<ReturnType<BrokerAuthority['authorizeRelease']>>>();
  let observeRelease = () => {};
  const authority: BrokerAuthority = {
    authenticate: async request => ({ userId: String(request.headers['x-fixture-user']) }),
    async reserve(identity, segment, token) {
      const binding = { identity, segment: segment as CallSegmentRef, tokenDigest: token };
      receipts.set(token, { binding, state: 'reserved', providerCallId: null });
      return binding;
    },
    async created(binding, providerCallId) { receipts.set(binding.tokenDigest, { binding, state: 'created', providerCallId }); },
    async ended(binding) { receipts.get(binding.tokenDigest)!.state = 'ended'; },
    async rejected(binding) { receipts.get(binding.tokenDigest)!.state = 'rejected'; },
    async isEnded(binding) { return receipts.get(binding.tokenDigest)!.state === 'ended'; },
    async authorizeRelease(identity, token) {
      const receipt = receipts.get(token);
      if (receipt?.binding.identity.userId !== identity.userId) throw new RepositoryError('forbidden');
      observeRelease();
      return { ...receipt };
    },
  };
  let creations = 0;
  const hangups: string[] = [];
  const stopped: string[] = [];
  let retryBarrier = Promise.resolve();
  const b = await broker(t, config, async url => {
    if (String(url).endsWith('/hangup')) {
      hangups.push(String(url));
      await retryBarrier;
      return new Response(null, { status: hangups.length === 1 ? 502 : 200 });
    }
    return new Response('v=0\r\nanswer', { headers: { Location: `/v1/realtime/calls/rtc_${++creations}` } });
  }, authority, {
    start: (_, id) => ({ async stop() { stopped.push(id); } }), async shutdown() {},
  });
  const a = { 'x-fixture-user': 'first' };
  const other = { 'x-fixture-user': 'second' };
  const start = (headers: typeof a) => b.post({ sdp: 'v=0\r\noffer', segment: {
    sessionId: headers['x-fixture-user'], segmentId: `segment-${headers['x-fixture-user']}`, connectionEpoch: 1,
  } }, headers);
  const first = await (await start(a)).json();
  assert.equal((await start(other)).status, 429);
  const later = Date.now() + (config.maxDurationSeconds + 1) * 1000;
  t.mock.method(Date, 'now', () => later);
  const second = await (await start(other)).json();
  assert.equal(creations, 2);
  assert.equal((await b.end(first.releaseToken, other)).status, 403);
  const old = receipts.get(first.releaseToken)!;
  for (const providerCallId of [null, 'rtc_2', '../rtc_invalid']) {
    receipts.set(first.releaseToken, { ...old, providerCallId });
    assert.equal((await b.end(first.releaseToken, a)).status, 409);
  }
  receipts.set(first.releaseToken, old);
  assert.equal(hangups.length, 0);
  assert.equal((await b.end(first.releaseToken, a)).status, 502);
  assert.equal(receipts.get(first.releaseToken)?.state, 'created');
  // Both attempts must see the unconfirmed receipt while the first retry is in flight.
  retryBarrier = new Promise<void>(resolve => {
    let received = 0;
    observeRelease = () => { if (++received === 2) setImmediate(resolve); };
  });
  const retries = await Promise.all([b.end(first.releaseToken, a), b.end(first.releaseToken, a)]);
  assert.deepEqual(retries.map(response => response.status), [200, 200]);
  assert.deepEqual(await (await b.end(first.releaseToken, a)).json(), { ended: true });
  assert.deepEqual(hangups, Array(2).fill('https://api.openai.com/v1/realtime/calls/rtc_1/hangup'));
  assert.deepEqual(stopped, ['rtc_1']);
  assert.equal(receipts.get(second.releaseToken)?.state, 'created');
  assert.equal((await start(a)).status, 429);
  assert.equal((await b.end(second.releaseToken, other)).status, 200);
  assert.equal(hangups.at(-1), 'https://api.openai.com/v1/realtime/calls/rtc_2/hangup');
  assert.deepEqual(stopped, ['rtc_1', 'rtc_2']);
});

test('an already absent WebRTC call releases only on the exact provider code for the known call', async t => {
  for (const [status, code, absent] of [
    [404, 'call_id_not_found', true], [404, 'model_not_found', false], [404, null, false],
    [404, ['call_id_not_found'], false], [500, 'call_id_not_found', false],
  ] as const) {
    const b = await broker(t, config, async url => String(url).endsWith('/rtc_fixture/hangup')
      ? Response.json({ error: { code, message: 'PRIVATE_PROVIDER_MESSAGE' } }, { status }) : answer());
    const first = await (await b.post()).json();
    const result = await b.end(first.releaseToken);
    assert.equal(result.status, absent ? 200 : 502);
    assert.doesNotMatch(await result.text(), /PRIVATE_PROVIDER_MESSAGE|call_id_not_found/);
    assert.equal((await b.post()).status, absent ? 200 : 429);
  }
});

test('failed hangup preserves the lease and an explicit release retry can recover it', async t => {
  let canEnd = false; let creations = 0;
  const b = await broker(t, config, async url => {
    if (String(url).endsWith('/hangup')) return new Response(null, { status: canEnd ? 200 : 502 });
    creations++; return answer();
  });
  const first = await (await b.post()).json();
  assert.equal((await b.end(first.releaseToken)).status, 502);
  assert.equal((await b.post()).status, 429); assert.equal(creations, 1);
  canEnd = true; assert.equal((await b.end(first.releaseToken)).status, 200);
  assert.equal((await b.post()).status, 200); assert.equal(creations, 2);
});

test('concurrent release is idempotent and session creation waits for confirmed hangup', async t => {
  let finishHangup!: () => void; let started!: () => void; let creations = 0; let hangups = 0;
  const beginning = new Promise<void>(resolve => { started = resolve; });
  const b = await broker(t, config, async url => {
    if (String(url).endsWith('/hangup')) {
      hangups++; started(); await new Promise<void>(resolve => { finishHangup = resolve; });
      return new Response(null, { status: 200 });
    }
    creations++; return answer();
  });
  const first = await (await b.post()).json();
  const closing = b.end(first.releaseToken); await beginning;
  // fetch() schedules transport; it does not prove that the broker received the
  // duplicate before the next lease replaced the old token. Hold hangup until
  // both requests have actually entered their waiting paths.
  const duplicateArrived = new Promise<void>(resolve => b.server.once('request', request => {
    request.once('end', () => setImmediate(resolve));
  }));
  const duplicate = b.end(first.releaseToken); await duplicateArrived;
  const nextArrived = new Promise<void>(resolve => b.server.once('request', () => setImmediate(resolve)));
  const next = b.post(); await nextArrived;
  assert.equal(creations, 1); assert.equal(hangups, 1);
  finishHangup();
  assert.equal((await closing).status, 200); assert.equal((await duplicate).status, 200);
  assert.equal((await next).status, 200); assert.equal(creations, 2); assert.equal(hangups, 1);
});

test('missing or unsafe provider call locations retain the conservative lease', async t => {
  for (const location of ['', 'https://foreign.invalid/v1/realtime/calls/rtc_fixture', '/v1/realtime/calls/../../other',
    '/v1/realtime/calls/rtc_fixture?secret=fixture']) {
    let calls = 0;
    const b = await broker(t, config, async () => {
      calls++; return new Response('v=0\r\nfixture-answer', { headers: { Location: location } });
    });
    assert.equal((await b.post()).status, 502); assert.equal((await b.post()).status, 429); assert.equal(calls, 1);
  }
});

test('an aborted browser setup hangs up a successful upstream call before releasing its lease', async t => {
  let giveAnswer!: () => void; let creationStarted!: () => void; let callEnded!: () => void; let creations = 0;
  const creating = new Promise<void>(resolve => { creationStarted = resolve; });
  const ended = new Promise<void>(resolve => { callEnded = resolve; });
  const b = await broker(t, config, async url => {
    if (String(url).endsWith('/hangup')) { callEnded(); return new Response(null, { status: 200 }); }
    if (++creations === 1) { creationStarted(); await new Promise<void>(resolve => { giveAnswer = resolve; }); }
    return answer();
  });
  const controller = new AbortController();
  const requestPromise = fetch(`${b.url}/api/realtime/session`, { method: 'POST', signal: controller.signal,
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ sdp: 'v=0\r\nfixture-offer' }) });
  const cancelled = assert.rejects(requestPromise, { name: 'AbortError' });
  await creating; controller.abort(); await cancelled;
  // The client socket must close before the injected upstream responds.
  await new Promise(resolve => setTimeout(resolve, 10)); giveAnswer(); await ended;
  assert.equal((await b.post()).status, 200); assert.equal(creations, 2);
});

test('an ambiguous upstream failure retains its lease while a definitive rejection permits retry', async t => {
  let uncertainCalls = 0;
  const uncertain = await broker(t, config, async () => { uncertainCalls++; throw new Error('Injected timeout after dispatch'); });
  assert.equal((await uncertain.post()).status, 502);
  assert.equal((await uncertain.post()).status, 429); assert.equal(uncertainCalls, 1);
  let rejectedCalls = 0;
  const rejected = await broker(t, config, async () => ++rejectedCalls === 1 ? new Response('', { status: 401 }) : answer());
  assert.equal((await rejected.post()).status, 502); assert.equal((await rejected.post()).status, 200);
});

test('unusable successful SDP closes a known provider call before allowing an explicit retry', async t => {
  const unusableAnswers = [
    () => new Response('invalid SDP', { headers: { Location: '/v1/realtime/calls/rtc_fixture' } }),
    () => new Response(new ReadableStream({ start(controller) { controller.error(new Error('Injected provider body failure')); } }),
      { headers: { Location: '/v1/realtime/calls/rtc_fixture' } }),
  ];
  for (const unusable of unusableAnswers) {
    let creations = 0; let hangups = 0;
    const b = await broker(t, config, async url => {
      if (String(url).endsWith('/rtc_fixture/hangup')) { hangups++; return new Response(null, { status: 200 }); }
      return ++creations === 1 ? unusable() : answer();
    });
    const failed = await b.post();
    assert.equal(failed.status, 502); assert.doesNotMatch(await failed.text(), /Injected|rtc_fixture|releaseToken/);
    assert.equal(hangups, 1);
    assert.equal((await b.post()).status, 200); assert.equal(creations, 2);
  }
});

test('an unusable successful SDP retains its lease when the known call cannot be hung up', async t => {
  let creations = 0; let hangups = 0;
  const b = await broker(t, config, async url => {
    if (String(url).endsWith('/rtc_fixture/hangup')) { hangups++; return new Response(null, { status: 502 }); }
    creations++; return new Response('invalid SDP', { headers: { Location: '/v1/realtime/calls/rtc_fixture' } });
  });
  assert.equal((await b.post()).status, 502); assert.equal(hangups, 1);
  assert.equal((await b.post()).status, 429); assert.equal(creations, 1);
});
