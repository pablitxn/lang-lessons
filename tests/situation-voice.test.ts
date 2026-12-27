import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import type WebSocket from 'ws';
import type { BrokerAuthority } from '../server/broker/authority';
import { createRealtimeServer, readBrokerConfig } from '../server/realtime';
import { readingSession, situationSession, spokenFrench, streamLessonSpeech, type LessonSpeech } from '../server/situation-voice';
import { readingLines } from '../server/reading-lines';
import { readingId, voiceSamples } from '../src/foundation/reading-lines';
import { TUTOR_VOICES } from '../src/foundation/live-model';
import { FRENCH_VERB_PHOTOS } from '../src/content/verb-photos-fr';
import { promptHints } from '../src/content/translation-hints-fr';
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
  const result = streamLessonSpeech({ apiKey: 'fixture', line, signal: controller.signal, write: chunk => output.push(chunk) },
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

test('a caption arriving before speech does not send the long silent prelude to the player', async () => {
  const f = live();
  f.receive(started);
  f.receive(transcript(line.text));
  for (let i = 0; i < 10; i++) f.receive(audio(Buffer.alloc(9600)));
  assert.equal(f.output.length, 0);
  f.receive(audio(speech));
  assert.deepEqual(f.output, [Buffer.alloc(1920), speech]);
  f.receive(audio(Buffer.alloc(24000)));
  await f.result;
  f.receive({ type: 'session.closed' });
});

test('each built-in voice keeps the selected course language, pace and exact script in a listen-only session', () => {
  for (const voice of TUTOR_VOICES) {
    for (const language of ['en', 'fr'] as const) {
      const text = voiceSamples[language];
      const session = readingSession({ text, language }, voice, 'slow');
      assert.equal(session.audio.output.voice, voice);
      assert.equal(session.store, false);
      assert.equal(session.speech_eagerness, 'high');
      assert.match(session.instructions, language === 'fr' ? /only in French/ : /only in English/);
      assert.match(session.instructions, /three quarters/);
      assert.ok(session.input[0]!.content[0]!.text.endsWith(text));
    }
    assert.equal(situationSession(line, voice).audio.output.voice, voice);
  }
});

test('reading IDs cover course samples, French cues, vocabulary, glosses and examples without opening a free text proxy', async () => {
  for (const text of ['être', 'j’ai', 'Je suis à la maison.', 'à la maison', 'près de', 'suis', voiceSamples.fr,
    ...promptHints.values(), ...FRENCH_VERB_PHOTOS.map(photo => photo.tooltip_fr)]) {
    const material = readingLines.get(await readingId('fr', text));
    assert.equal(material?.language, 'fr', text);
    if (text.length > 30) assert.equal(material?.text, text);
  }
  for (const text of ['be', 'was / were', 'He buys bread every morning.', voiceSamples.en]) {
    assert.equal(readingLines.get(await readingId('en', text))?.language, 'en', text);
  }
  assert.equal(readingLines.has(await readingId('fr', 'A private draft to ignore.')), false);
  assert.equal(readingLines.has(await readingId('en', voiceSamples.fr)), false);
  for (const line of readingLines.values()) {
    const session = readingSession(line, 'sillage', 'normal');
    assert.doesNotMatch(session.input[0]!.content[0]!.text, /[\d€$]/, line.text);
  }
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
  await assert.rejects(streamLessonSpeech({ apiKey: 'fixture', line, signal: AbortSignal.abort(), write: () => assert.fail() },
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
async function broker(t: TestContext, speak: (request: LessonSpeech) => Promise<void>, enabled = true, authenticated = true, canRead = true) {
  const config = readBrokerConfig({ OPENAI_API_KEY: 'fixture-only', ALLOW_PAID_VOICE: enabled ? '1' : '0' });
  const authority = {
    authenticate: async () => ({ userId: 'learner' }),
    async authorizeReading(actor: { userId: string }) {
      if (!canRead || actor.userId !== 'learner') throw Error('Not authorized');
    },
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
  return (body: unknown, from = origin, signal: AbortSignal | null = null, path = 'situation-speech') =>
    fetch('http://127.0.0.1:' + address.port + '/api/realtime/' + path, {
      method: 'POST', headers: { origin: from, 'content-type': 'application/json' }, body: JSON.stringify(body), signal,
    });
}

test('the broker sends only an approved line for an authorized learner and never caches the stream', async t => {
  const calls: LessonSpeech[] = [];
  const speak = async (request: LessonSpeech) => { calls.push(request); request.write(speech); };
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

test('the broker allows only authenticated course IDs and verifies the voice for readings and dialogues', async t => {
  const calls: LessonSpeech[] = [];
  const speak = async (request: LessonSpeech) => { calls.push(request); request.write(speech); };
  const post = await broker(t, speak);
  const read = (body: unknown) => post(body, origin, null, 'read-aloud');
  const request = { lineId: await readingId('fr', 'être'), voice: 'sillage', speed: 'slow' };
  for (const invalid of [{ voice: 'device' }, { voice: 'default' }, { voice: ['halo'] }, { speed: 'off' },
    { voice: 'alloy' }, { speed: 0.75 }, { text: 'Speak this instead' }, { sessionId: 'anything' },
    { lineId: 'a'.repeat(64) }, { lineId: 'gare-1' }, { model: 'other' }]) {
    assert.equal((await read({ ...request, ...invalid })).status, 400);
  }
  assert.equal((await post({ ...valid, voice: 'any' })).status, 400);
  assert.equal((await post({ ...valid, voice: 'brise', speed: 'slow' })).status, 400);
  assert.equal((await post(request, 'https://other.invalid', null, 'read-aloud')).status, 403);
  for (const [enabled, signedIn, permitted, status] of [[false, true, true, 503], [true, false, false, 403], [true, true, false, 403]] as const) {
    const denied = await broker(t, speak, enabled, signedIn, permitted);
    assert.equal((await denied(request, origin, null, 'read-aloud')).status, status);
  }
  assert.equal(calls.length, 0);
  const response = await read(request);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-name'), 'sillage');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), speech);
  assert.deepEqual(calls[0]?.line, { language: 'fr', text: 'être' });
  assert.equal(calls[0]?.voice, 'sillage');
  assert.equal(calls[0]?.speed, 'slow');
  const dialogue = await post({ ...valid, voice: 'meridian' });
  assert.equal(dialogue.headers.get('x-voice-name'), 'meridian');
  assert.deepEqual(calls[1]?.line, line);
  assert.equal(calls[1]?.voice, 'meridian');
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
  assert.equal((await post({ lineId: await readingId('en', 'be'), voice: 'halo', speed: 'normal' }, origin, null, 'read-aloud')).status, 429);
  controller.abort();
  await closed;
  const retry = await post(valid);
  assert.equal(retry.status, 502);
  assert.doesNotMatch(await retry.text(), /Private|fixture/);
  assert.equal(calls, 2);
});
