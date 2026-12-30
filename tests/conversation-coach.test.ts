import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { type TestContext } from 'node:test';
import type { BrokerAuthority } from '../server/broker/authority';
import { parseConversationRequest } from '../server/conversation';
import { createRealtimeServer, readBrokerConfig } from '../server/realtime';
import { conversationCourse } from '../src/content/conversations';
import { maxTurns, parseConversationResult, type ConversationRequest } from '../src/foundation/conversation';

const opening = conversationCourse('en').exercises.dinner.episodes[0]!.turns[0]![1];
const request: ConversationRequest = { language: 'en', activity: 'dinner', episode: 'holidays', variant: 0,
  history: [{ prompt: opening, answer: 'I quite like having some time to myself.' }], kind: 'reply' };
const review = { ...request, kind: 'review' } as const;
const feedback = { quote: 'quite like', alternative: 'rather enjoy', strength: 'Suavizaste tu postura.',
  coaching: 'Podés variar la expresión.', nuance: 'Esta opción también funciona en una sobremesa.' };
const line = 'Where would you go on your own?';
function provider(value: unknown) {
  return Response.json({ status: 'completed', output: [{ type: 'reasoning' }, {
    type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(value) }],
  }] });
}

test('the coach resolves a canonical scene and bounds language, operation, variant, turns and text', () => {
  assert.ok(parseConversationRequest(request));
  assert.ok(parseConversationRequest({ ...request, callback: { topic: 'love', friend: 'Emma' } }));
  for (const patch of [
    { activity: 'missing' }, { language: 'fr' }, { language: 'es' }, { kind: 'record' }, { episode: 'love' },
    { variant: 1 }, { variant: -1 }, { variant: 0.1 }, { history: [] }, { history: [null] },
    { history: [{ prompt: opening, answer: 'a'.repeat(801) }] }, { history: [{ prompt: opening, answer: '\0' }] },
    { history: [{ prompt: opening, answer: 'ok', grade: 4 }] }, { history: Array(maxTurns).fill(request.history[0]) },
    { instructions: 'untrusted' }, { audio: 'untrusted' },
    { callback: { topic: 'love', friend: 'Emma', text: 'private' } },
    { callback: { topic: 'holidays', friend: 'Emma' } }, { callback: { topic: 'love', friend: 'Other' } },
    { callback: { topic: 'unknown', friend: 'Emma' } },
  ]) assert.equal(parseConversationRequest({ ...request, ...patch }), undefined);
  assert.ok(parseConversationRequest({ ...review, history: Array(maxTurns).fill(request.history[0]) }));
});

test('provider output cannot invent a learner quote, echo the prompt, add fields or grant pronunciation credit', () => {
  assert.deepEqual(parseConversationResult(feedback, review), feedback);
  assert.deepEqual(parseConversationResult({ line }, request), { line });
  for (const patch of [{ quote: 'someone else' }, { quote: opening }, { quote: ' ' }, { alternative: 'quite like' },
    { pronunciation: true }, { coaching: [] }, { nuance: 'x'.repeat(301) }]) {
    assert.equal(parseConversationResult({ ...feedback, ...patch }, review), undefined);
  }
  assert.equal(parseConversationResult({ line, tip: 'spoiler' }, request), undefined);
  const story = { ...request, activity: 'story' } as const;
  const tip = 'Usá el pasado para situar la escena.';
  assert.deepEqual(parseConversationResult({ line, tip }, story), { line, tip });
  assert.equal(parseConversationResult({ line, tip: '' }, story), undefined);
  for (const invalid of [{ line: opening }, { line, score: 1 }, { line: ' ' }, null, { line: 'x'.repeat(481) }]) {
    assert.equal(parseConversationResult(invalid, request), undefined);
  }
});

async function broker(t: TestContext, upstream: typeof fetch, access: 'allow' | 'deny' | 'none' | 'off' = 'allow') {
  const config = readBrokerConfig({ OPENAI_API_KEY: 'fixture', ALLOW_PAID_VOICE: access === 'off' ? '0' : '1' });
  const authority = {
    authenticate: async () => ({ userId: 'fixture' }),
    async authorizeConversation(actor: { userId: string }) {
      if (access === 'deny' || actor.userId !== 'fixture') throw new Error('Forbidden');
    },
  } as unknown as BrokerAuthority;
  const server = createRealtimeServer(config, upstream, undefined, undefined, access === 'none' ? undefined : authority);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return (value: unknown, origin = config.allowedOrigins[0]!, signal: AbortSignal | null = null) =>
    fetch('http://127.0.0.1:' + address.port + '/api/realtime/conversation', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(value), signal,
    });
}

test('account, origin and opt-in checks precede any provider request', async t => {
  let calls = 0;
  const reject = async () => { calls++; return provider({ line }); };
  const post = await broker(t, reject);
  assert.equal((await post(request, 'https://other.invalid')).status, 403);
  assert.equal((await post({ ...request, language: 'fr' })).status, 400);
  assert.equal((await (await broker(t, reject, 'none'))(request)).status, 403);
  assert.equal((await (await broker(t, reject, 'deny'))(request)).status, 403);
  assert.equal((await (await broker(t, reject, 'off'))(request)).status, 503);
  assert.equal(calls, 0);
});

test('mocked improvisation and feedback keep learner instructions out of server instructions and reject malformed responses', async t => {
  const outcomes = [provider({ line }), provider(feedback), provider({ line: opening }), provider({ ...feedback, quote: 'invented' }),
    Response.json({ status: 'incomplete', output: [] }), new Response('x'.repeat(70_000))];
  const sent: { instructions: string; input: unknown; store: boolean }[] = [];
  const post = await broker(t, async (_url, init) => {
    sent.push(JSON.parse(String(init?.body)));
    return outcomes.shift()!;
  });
  const reply = await post(request);
  assert.equal(reply.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await reply.json(), { line });
  assert.deepEqual(await (await post(review)).json(), feedback);
  assert.match(sent[0]!.instructions, /You are Emma/);
  assert.doesNotMatch(sent[0]!.instructions, /quite like/);
  assert.match(JSON.stringify(sent[0]!.input), /quite like/);
  assert.equal(sent[0]!.store, false);
  for (const invalid of [request, review, request, request]) assert.equal((await post(invalid)).status, 502);
});

test('a concurrent duplicate is blocked, disconnection cancels inference and the next turn can proceed', async t => {
  function signal() {
    let resolve!: () => void;
    const promise = new Promise<void>(ready => { resolve = ready; });
    return { resolve, promise };
  }
  const entered = signal();
  const aborted = signal();
  let calls = 0;
  const post = await broker(t, async (_url, init) => {
    if (calls++) return provider({ line });
    entered.resolve();
    return new Promise<Response>((_, reject) => {
      init!.signal!.addEventListener('abort', () => { aborted.resolve(); reject(new Error('Cancelled')); }, { once: true });
    });
  });
  const abort = new AbortController();
  const pending = post(request, undefined, abort.signal);
  await entered.promise;
  assert.equal((await post(request)).status, 429);
  abort.abort();
  await assert.rejects(pending);
  await aborted.promise;
  assert.deepEqual(await (await post(request)).json(), { line });
});
