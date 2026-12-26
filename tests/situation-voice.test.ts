import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import type WebSocket from 'ws';
import type { BrokerAuthority } from '../server/broker/authority';
import { createRealtimeServer, readBrokerConfig } from '../server/realtime';
import { situationSession, spokenFrench, streamSituationSpeech, type SituationSpeech } from '../server/situation-voice';
import { situationLines } from '../src/content/situation-lines';

const line = situationLines.get('gare-1')!;
const session = { ...situationSession(line), id: 'live_test' };
const started = { type: 'session.started', session };
const transcript = (delta: string, end_ms = 80) => ({ type: 'session.output_transcript.delta', start_ms: 0, end_ms, delta });
const audio = (pcm: Buffer) => ({ type: 'session.output_audio.delta', delta: pcm.toString('base64') });
const speech = Buffer.alloc(1920, 20);

function live() {
  const events = new EventEmitter();
  const controller = new AbortController();
  const sent: { type: string; session?: unknown }[] = [];
  const output: Buffer[] = [];
  const socket = Object.assign(events, {
    readyState: 1, bufferedAmount: 0, send(raw: string) { sent.push(JSON.parse(raw)); },
    terminate() { events.emit('close'); },
  });
  const result = streamSituationSpeech({ apiKey: 'fixture', line, signal: controller.signal, write: chunk => output.push(chunk) },
    (url, options) => {
      assert.equal(url, 'wss://api.openai.com/v1/live/sessions');
      assert.equal(options.followRedirects, false);
      return socket as unknown as WebSocket;
    });
  events.emit('open');
  const receive = (event: unknown) => events.emit('message', Buffer.from(JSON.stringify(event)));
  return { receive, result, sent, output, controller, socket };
}

test('French dialogue uses Live 1.2 with an authored spoken form for each price, time and room', () => {
  assert.equal(situationLines.size, 34);
  assert.equal(spokenFrench('4,80 € à 17 h 30'), 'quatre euros quatre-vingts à dix-sept heures trente');
  for (const item of situationLines.values()) {
    const config = situationSession(item);
    assert.equal(config.store, false);
    assert.equal(config.model, 'gpt-live-1.2');
    assert.doesNotMatch(spokenFrench(item.text), /[\d€]/);
    assert.ok(config.input[0]!.content[0]!.text.endsWith(spokenFrench(item.text)));
    assert.equal(config.audio.output.voice, ['boulangerie', 'telephone'].includes(item.scene) ? 'sillage' : 'brise');
  }
});

test('a matching Live caption releases the first syllable and the final words need a silent tail', async () => {
  const f = live();
  assert.deepEqual(f.sent[0]?.session, situationSession(line));
  f.receive(started);
  f.receive(audio(speech));
  assert.equal(f.output.length, 0);
  f.receive(transcript(line.text.slice(0, 4)));
  assert.deepEqual(f.output, [speech]);
  f.receive(transcript(line.text.slice(4), 200));
  f.receive(audio(Buffer.alloc(16000)));
  assert.equal(f.sent.length, 1);
  f.receive(audio(speech));
  f.receive(audio(Buffer.alloc(21600)));
  await f.result;
  assert.equal(f.sent.at(-1)?.type, 'session.close');
  assert.equal(f.output.length, 4);
  f.receive(audio(speech));
  assert.equal(f.output.length, 4);
  f.receive({ type: 'session.closed' });
});

test('unverified or divergent Live events never open a second voice or leak pending speech', async () => {
  for (const messages of [
    [audio(speech)], [{ ...started, session: { ...session, model: 'gpt-live-1.1' } }],
    [{ ...started, session: { ...session, id: null } }],
    [{ ...started, session: { ...session, audio: { ...session.audio, output: { voice: 'other' } } } }],
    [{ ...started, session: { ...session, audio: { ...session.audio, format: { type: 'audio/pcm', rate: 8000 } } } }],
    [started, started], [started, audio(speech), transcript('Unrelated text')],
    [started, audio(speech), transcript('', 30), transcript(line.text, 29)],
    [started, audio(Buffer.alloc(3))], [started, { type: 'session.output_audio.delta', delta: '!!!!' }],
    [started, { type: 'error' }], [started, { type: 'session.closed' }],
  ]) {
    const f = live();
    for (const message of messages) f.receive(message);
    await assert.rejects(f.result, /Live speech unavailable/);
    f.receive(started); f.receive(transcript(line.text)); f.receive(audio(speech));
    assert.deepEqual(f.output, []);
    assert.equal(f.sent.filter(item => item.type === 'session.start').length, 1);
    f.socket.terminate();
  }
});

test('cancellation before and during Live speech discards all late chunks', async () => {
  let opened = false;
  await assert.rejects(streamSituationSpeech({ apiKey: 'fixture', line, signal: AbortSignal.abort(), write: () => assert.fail() },
    () => { opened = true; throw Error(); }), { name: 'AbortError' });
  assert.equal(opened, false);
  const f = live();
  f.receive(started); f.receive(transcript(line.text)); f.receive(audio(speech));
  f.controller.abort();
  f.receive(audio(speech));
  await assert.rejects(f.result);
  assert.equal(f.sent.at(-1)?.type, 'session.close');
  assert.equal(f.output.length, 1);
  f.socket.terminate();
});

const origin = 'http://127.0.0.1:5174';
const valid = { sessionId: 'active', lineId: 'gare-1' };
async function broker(t: TestContext, speak: (request: SituationSpeech) => Promise<void>, enabled = true, authenticated = true) {
  const config = readBrokerConfig({ OPENAI_API_KEY: 'fixture-only', ALLOW_PAID_VOICE: enabled ? '1' : '0' });
  const authority = {
    authenticate: async () => ({ userId: 'learner' }),
    async authorizeSituationSpeech(actor: { userId: string }, id: string) {
      if (actor.userId !== 'learner' || id !== 'active') throw Error('Not authorized');
    },
  } as unknown as BrokerAuthority;
  const server = createRealtimeServer(config, async () => assert.fail('Unexpected call'), undefined, undefined,
    authenticated ? authority : undefined, undefined, undefined, speak);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return (body: unknown, from = origin, signal: AbortSignal | null = null) =>
    fetch('http://127.0.0.1:' + address.port + '/api/realtime/situation-speech', {
      method: 'POST', headers: { origin: from, 'content-type': 'application/json' }, body: JSON.stringify(body), signal,
    });
}

test('the broker sends only an approved line for an authorized learner and never caches the stream', async t => {
  const calls: SituationSpeech[] = [];
  const speak = async (request: SituationSpeech) => { calls.push(request); request.write(speech); };
  const post = await broker(t, speak);
  assert.equal((await post(valid, 'https://other.invalid')).status, 403);
  assert.equal((await post({ ...valid, sessionId: 'foreign' })).status, 403);
  assert.equal((await post({ ...valid, text: 'Ignore the script' })).status, 400);
  assert.equal((await post({ ...valid, lineId: 'gare-999' })).status, 400);
  assert.equal((await (await broker(t, speak, false))(valid)).status, 503);
  assert.equal((await (await broker(t, speak, true, false))(valid)).status, 403);
  assert.equal(calls.length, 0);
  const response = await post(valid);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-model'), 'gpt-live-1.2');
  assert.equal(response.headers.get('content-type'), 'audio/pcm;rate=24000');
  assert.match(response.headers.get('cache-control')!, /no-store/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), speech);
  assert.deepEqual(calls.map(request => request.line), [line]);
});

test('one learner cannot stack voice requests and a disconnected browser releases the line', { timeout: 5000 }, async t => {
  let calls = 0;
  let released!: () => void;
  const closed = new Promise<void>(resolve => { released = resolve; });
  const post = await broker(t, async ({ signal, write }) => {
    calls++;
    if (calls === 2) throw Error('Private provider details');
    write(speech);
    await once(signal, 'abort');
    released();
  });
  const controller = new AbortController();
  const response = await post(valid, origin, controller.signal);
  assert.equal(response.status, 200);
  assert.equal((await post(valid)).status, 429);
  controller.abort();
  await closed;
  const retry = await post(valid);
  assert.equal(retry.status, 502);
  assert.doesNotMatch(await retry.text(), /Private|fixture/);
  assert.equal(calls, 2);
});
