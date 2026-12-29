import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import type WebSocket from 'ws';
import type { BrokerAuthority } from '../server/broker/authority';
import { createRealtimeServer, readBrokerConfig } from '../server/realtime';
import { readingSession, situationSession, spokenFrench, spokenPortuguese, streamLessonSpeech, type LessonSpeech } from '../server/situation-voice';
import { readingLines } from '../server/reading-lines';
import { readingId, voiceSamples } from '../src/foundation/reading-lines';
import { TUTOR_VOICES } from '../src/foundation/live-model';
import { PORTUGUESE_VERBS } from '../src/content/verbs-pt';
import { PORTUGUESE_VERB_PHOTOS } from '../src/content/verb-photos-pt';
import { PORTUGUESE_SENTENCES } from '../src/content/sentences-pt';
import { portugueseHints } from '../src/content/translation-hints-pt';
import { FRENCH_VERB_PHOTOS } from '../src/content/verb-photos-fr';
import { promptHints } from '../src/content/translation-hints-fr';
import { situationLines } from '../src/content/situation-lines';

const line = situationLines.get('gare-1')!;
const session = { ...situationSession(line), id: 'live_test' };
const started = { type: 'session.started', session };
const transcript = (delta: string, end_ms = 80) => ({ type: 'session.output_transcript.delta', start_ms: 0, end_ms, delta });
const audio = (pcm: Buffer) => ({ type: 'session.output_audio.delta', delta: pcm.toString('base64') });
const speech = Buffer.alloc(1920, 20);

function live(script = line) {
  const events = new EventEmitter();
  const controller = new AbortController();
  const sent: { type: string; session?: unknown }[] = [];
  const output: Buffer[] = [];
  const socket = Object.assign(events, {
    readyState: 1, bufferedAmount: 0, send(raw: string) { sent.push(JSON.parse(raw)); },
    terminate() { events.emit('close'); },
  });
  const result = streamLessonSpeech({ apiKey: 'fixture', line: script, signal: controller.signal, write: chunk => output.push(chunk) },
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
  const frenchLines = [...situationLines.values()].filter(line => line.language === 'fr');
  assert.equal(frenchLines.length, 34);
  assert.equal(spokenFrench('4,80 € à 17 h 30'), 'quatre euros quatre-vingts à dix-sept heures trente');
  for (const item of frenchLines) {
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
    for (const language of ['en', 'fr', 'pt'] as const) {
      const text = voiceSamples[language];
      const session = readingSession({ text, language }, voice, 'slow');
      assert.equal(session.audio.output.voice, voice);
      assert.equal(session.store, false);
      assert.equal(session.speech_eagerness, 'high');
      assert.match(session.instructions, language === 'pt' ? /only in Brazilian Portuguese/ : language === 'fr' ? /only in French/ : /only in English/);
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
    async authorizeSituationSpeech(actor: { userId: string }, id: string, language: string) {
      if (actor.userId !== 'learner' || id !== (language === 'pt' ? 'pt-active' : 'active')) throw Error('Not authorized');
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

test('Portuguese prices, schedule and course text are authorized by course ID and voiced as Brazilian Portuguese', async () => {
  const lines = [...situationLines].filter(([, item]) => item.language === 'pt');
  assert.equal(lines.length, 36);
  assert.equal(spokenPortuguese('Até 2035'), 'Até dois mil e trinta e cinco');
  assert.equal(spokenPortuguese('R$ 48,00 às 5h30'), 'quarenta e oito reais às cinco e meia');
  assert.equal(spokenPortuguese('Sai às 15:45 e chega às 17h50.'), 'Sai às três e quarenta e cinco e chega às cinco e cinquenta.');
  assert.equal(spokenPortuguese('Às 14h, 17 h 30 ou 18:30?'), 'Às duas, cinco e meia ou seis e meia?');
  for (const [id, item] of lines) {
    assert.ok(id.startsWith('pt-'));
    const session = situationSession(item);
    assert.equal(session.store, false);
    assert.match(session.instructions, /Brazilian Portuguese/);
    assert.equal(session.audio.output.voice, ['boulangerie', 'telephone'].includes(item.scene) ? 'tempo' : 'bossa');
    assert.ok(session.input[0]!.content[0]!.text.endsWith(item.text));
  }
  for (const text of ['estar', 'pôr', 'tô', 'a gente', voiceSamples.pt,
    ...PORTUGUESE_VERBS.flatMap(verb => verb.tenseExamples!.map(item => item.text)),
    ...PORTUGUESE_VERB_PHOTOS.map(item => item.tooltip_pt), ...[...portugueseHints.values()].map(item => item.hint),
    ...PORTUGUESE_SENTENCES.flatMap(sentence => sentence.alternatives.map(item => item.text))]) {
    assert.equal(readingLines.get(await readingId('pt', text))?.language, 'pt', text);
  }
  assert.equal(readingLines.has(await readingId('pt', 'Rascunho particular do aluno.')), false);
});

function portugueseStream(id: string) {
  const script = situationLines.get('pt-' + id)!;
  const f = live(script);
  f.receive({ type: 'session.started', session: { ...situationSession(script), id: 'live_pt' } });
  return f;
}

test('Brazilian Live captions can split hours, minutes and amounts anywhere in a station exchange', async () => {
  for (const [id, caption] of [
    ['gare-1', 'Boa tarde! O trem das 15h está lotado. O das 16:30 custa R$ 42,00. Quer reservar?'],
    ['gare-1', 'Boa tarde! O trem das 3:00 está lotado. O das 4h30 custa 42 reais. Quer reservar?'],
    ['gare-2', 'Chega às 18:15 da tarde. O direto sai às 15h45 e chega às 17:50. Custa R$48. Qual você prefere?'],
    ['telephone-2', 'Sem problema! Tenho um horário na quinta às 2h da tarde. Serve para você?'],
  ] as const) {
    const f = portugueseStream(id);
    f.receive(audio(speech));
    let ms = 0;
    for (const character of caption) f.receive(transcript(character, ++ms));
    f.receive(audio(Buffer.alloc(21600)));
    await f.result;
    assert.equal(f.output.length, 2);
    assert.equal(f.sent.filter(item => item.type === 'session.start').length, 1);
    f.socket.terminate();
  }
});

test('incomplete Brazilian prices withhold audio until confirmed and reject a different amount', async () => {
  for (const [tail, valid] of [['2,00. Quer reservar?', true], ['8,00. Quer reservar?', false]] as const) {
    const f = portugueseStream('gare-1');
    f.receive(transcript('Boa tarde! O trem das três está lotado. O das quatro e meia custa '));
    f.receive(audio(speech));
    f.receive(transcript('R$ 4', 100));
    f.receive(audio(speech));
    assert.equal(f.output.length, 1);
    f.receive(transcript(tail, 150));
    f.receive(audio(Buffer.alloc(21600)));
    if (valid) await f.result;
    else await assert.rejects(f.result, /Live speech unavailable/);
    assert.equal(f.output.length, valid ? 3 : 1);
    f.socket.terminate();
  }
});

test('all authored Brazilian lines stream across punctuation and word boundaries', async () => {
  for (const [id, script] of situationLines) {
    if (script.language !== 'pt') continue;
    const f = portugueseStream(id.slice(3));
    let ms = 0;
    for (const character of script.text) f.receive(transcript(character, ++ms));
    f.receive(audio(speech));
    f.receive(audio(Buffer.alloc(21600)));
    await f.result;
    assert.equal(f.output.length, 2, id);
    f.socket.terminate();
  }
});

test('a different time or a stalled hour cannot release unverified Brazilian speech', async () => {
  for (const tail of ['16h está lotado.', '1']) {
    const f = portugueseStream('gare-1');
    f.receive(transcript('Boa tarde! O trem das ' + tail));
    for (let i = 0; i < 26; i++) f.receive(audio(speech));
    await assert.rejects(f.result, /Live speech unavailable/);
    assert.deepEqual(f.output, []);
    f.socket.terminate();
  }
});

test('broker cannot play a Portuguese line against a French conversation or accept a client language override', async t => {
  const requests: LessonSpeech[] = [];
  const post = await broker(t, async request => { requests.push(request); request.write(speech); });
  const practice = { sessionId: 'pt-active', lineId: 'pt-gare-1' };
  assert.equal((await post({ ...practice, sessionId: 'active' })).status, 403);
  assert.equal((await post({ ...practice, lineId: 'gare-1' })).status, 403);
  assert.equal((await post({ ...practice, language: 'pt' })).status, 400);
  assert.equal(requests.length, 0);
  assert.equal((await post(practice)).status, 200);
  assert.deepEqual(requests[0]?.line, situationLines.get('pt-gare-1'));
});
