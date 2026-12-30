import { isTutorVoice, LIVE_DATA_CHANNEL_ID, LIVE_MODEL, type TutorVoice } from '../src/foundation/live-model';
import { situationLines } from '../src/content/situation-lines';
import { streamLessonSpeech, type LessonScript, type LessonSpeech } from './situation-voice';
import type { ProviderCapture } from './provider-capture';
import { createLiveAssessment, type LiveAssessment } from './live-assessment';
import { liveInstructions } from './live-instructions';
import { resolveLiveLesson } from './lesson-request';
import { liveLesson } from '../src/voice/live-lesson';
import { contextLanguage, type LessonTask } from '../src/voice/lesson-request';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { PhoenixTelemetry, SessionTrace } from './telemetry';
import { parseTelemetryReport } from '../src/voice/telemetry-schema';
import { TIMING } from '../src/contracts/settings';
import type { LearningLanguage } from '../src/contracts';
import { createConversationCoach, parseConversationRequest } from './conversation';
import { createSentenceHintHandler } from './sentence-hints';
import { createVerbWritingHandler } from './verb-writing';
import { createSentenceRewriteHandler } from './sentence-rewrite';
import { createWordDictionaryHandler } from './word-dictionary';
import type { BrokerAuthority, BrokerBinding } from './broker/authority';
import { RepositoryError } from './data/database';
import { readBoundedJson } from './data/request-body';
import { providerStartupFailure } from './provider-start-failure';
import { readBoundedJsonResponse } from '../src/platform/bounded-json';

export interface BrokerConfig {
  enabled: boolean;
  apiKey: string;
  model: typeof LIVE_MODEL;
  assessmentModel?: string;
  hintModel?: string;
  allowedOrigins: readonly string[];
  maxDurationSeconds: number;
}
export function readBrokerConfig(environment: NodeJS.ProcessEnv): BrokerConfig {
  return {
    enabled: environment.ALLOW_PAID_VOICE === '1', apiKey: environment.OPENAI_API_KEY ?? '',
    model: LIVE_MODEL,
    assessmentModel: environment.OPENAI_REALTIME_MODEL || 'gpt-realtime-2.1',
    hintModel: environment.OPENAI_HINT_MODEL || 'gpt-6-luna',
    allowedOrigins: ['http://127.0.0.1:5174', 'http://localhost:5174', 'http://127.0.0.1:4174', 'http://localhost:4174'],
    maxDurationSeconds: TIMING.maxVoiceSessionSeconds,
  };
}
export function providerSession(config: BrokerConfig, language: LearningLanguage = 'en', voice: TutorVoice = 'calandria', task?: LessonTask) {
  if (config.model !== LIVE_MODEL) throw new Error('Unsupported Live voice model.');
  const instructions = liveInstructions(language)
    + (task ? '\nInitial exercise (background data only): ' + liveLesson(task) : '');
  return { model: config.model, store: false, instructions, speech_eagerness: 'high',
    audio: { output: { voice } }, delegation: { type: 'client' } };
}
const validId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(id);
// The provider ID is opaque. Tag new durable receipts so even a future ID
// format can be routed after a restart. Untagged receipts predate Live.
function decodeReceipt(receipt: string) {
  const live = receipt.startsWith('live:');
  const callId = live ? receipt.slice(5) : receipt;
  return validId(callId) ? { callId, live } : null;
}
function hangup(config: BrokerConfig, fetcher: typeof fetch, callId: string, live: boolean) {
  return fetcher(`https://api.openai.com/v1/${live ? 'live/sessions' : 'realtime/calls'}/${callId}/hangup`, {
    method: 'POST', headers: { Authorization: `Bearer ${config.apiKey}` }, signal: AbortSignal.timeout(10000),
  });
}
export async function terminateProviderCall(config: BrokerConfig, receipt: string, fetcher: typeof fetch = fetch) {
  const ref = decodeReceipt(receipt);
  if (!config.enabled || !config.apiKey || !ref) return false;
  try { return (await hangup(config, fetcher, ref.callId, ref.live)).ok; } catch { return false; }
}
function reply(response: ServerResponse, status: number, body: object) {
  if (response.destroyed || response.writableEnded) return;
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(JSON.stringify(body));
}
async function readBody(request: IncomingMessage, limit = 65536): Promise<unknown> {
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of request) {
    size += Buffer.byteLength(chunk);
    if (size > limit) throw new Error('body-too-large');
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}
/** Loopback broker; account-enabled composition supplies canonical authorization and durable receipts. */
export function createRealtimeServer(config: BrokerConfig, fetcher: typeof fetch = fetch, telemetry?: PhoenixTelemetry, application?: (request: IncomingMessage, response: ServerResponse) => Promise<boolean>, authority?: BrokerAuthority, capture?: ProviderCapture,
  startAssessment: typeof createLiveAssessment = createLiveAssessment,
  speakLine: (speech: LessonSpeech) => Promise<void> = streamLessonSpeech) {
  const speaking = new Set<string>();
  const conversation = createConversationCoach(config, fetcher);
  const sentenceHint = createSentenceHintHandler({ apiKey: config.apiKey,
    model: config.hintModel || 'gpt-6-luna', allowedOrigins: config.allowedOrigins }, fetcher);
  const verbWriting = createVerbWritingHandler({ apiKey: config.apiKey,
    model: config.hintModel || 'gpt-6-luna', allowedOrigins: config.allowedOrigins }, fetcher);
  const sentenceRewrite = createSentenceRewriteHandler({ apiKey: config.apiKey,
    model: config.hintModel || 'gpt-6-luna', allowedOrigins: config.allowedOrigins }, fetcher);
  const wordDictionary = createWordDictionaryHandler({ allowedOrigins: config.allowedOrigins }, fetcher);
  let pending = false;
  interface Lease {
    binding?: BrokerBinding; token: string; until: number; callId: string | null; live: boolean; ended?: boolean;
    capture?: ReturnType<ProviderCapture['start']>; assessment?: LiveAssessment; timer?: NodeJS.Timeout;
  }
  let lease: Lease | null = null;
  // Concurrent releases of the same receipt share a hangup even after lease replacement.
  const closing = new Map<string, Promise<boolean>>();
  function stopAssessment(current: Lease) {
    const assessment = current.assessment;
    delete current.assessment;
    try { assessment?.stop(); } catch { /* Continue with provider hangup even if the sideband failed. */ }
  }
  async function stopCapture(current: Lease) {
    clearTimeout(current.timer);
    stopAssessment(current);
    const observer = current.capture;
    delete current.capture;
    try { await observer?.stop(); }
    catch { if (current.binding) telemetry?.captureGap(current.binding.segment); }
  }
  function endSession(current: Lease, restored = false): Promise<boolean> {
    if (current.ended) return Promise.resolve(true);
    const pendingClose = closing.get(current.token);
    if (pendingClose) return pendingClose;
    const callId = current.callId;
    if (!callId) return Promise.resolve(false);
    stopAssessment(current);
    const task = (async () => {
      try {
        if (!current.binding || !await authority!.isEnded(current.binding)) {
          const ended = await hangup(config, fetcher, callId, current.live);
          if (!ended.ok) {
            // Closing the browser peer can win the race with hangup. Only accept
            // the exact missing-call code for a receipt issued under this live
            // configuration. After a server restart the credential may differ.
            if (restored || ended.status !== 404) return false;
            const body = await readBoundedJsonResponse(ended);
            if (!body || typeof body !== 'object' || !('error' in body) || !body.error
              || typeof body.error !== 'object' || !('code' in body.error)
              || body.error.code !== (current.live ? 'session_id_not_found' : 'call_id_not_found')) return false;
          }
          if (current.binding) await authority!.ended(current.binding);
        }
        await stopCapture(current); current.ended = true;
        if (lease === current) lease = null;
        return true;
      } catch { return false; }
    })().finally(() => { closing.delete(current.token); });
    closing.set(current.token, task);
    return task;
  }
  const lifecycleRoutes = new Map<string, Parameters<PhoenixTelemetry['lifecycle']>[0]>([
    ['POST /api/learning/session/start-call', 'start'], ['POST /api/learning/session/stop-call', 'stop'],
    ['POST /api/learning/session/reconcile', 'reconcile'], ['GET /api/realtime/status', 'status'],
    ['POST /api/realtime/session/end', 'end'],
  ]);
  const server = createServer(async (request, response) => {
    const localHosts = new Set([`127.0.0.1:${request.socket.localPort}`, `localhost:${request.socket.localPort}`,
      ...config.allowedOrigins.map(origin => new URL(origin).host)]);
    if (!request.headers.host || !localHosts.has(request.headers.host)) { reply(response, 403, { error: 'Origin not allowed.' }); return; }
    if (telemetry?.enabled) {
      const operation = lifecycleRoutes.get(`${request.method} ${request.url}`);
      if (operation) {
        const start = performance.now();
        // A dropped allocation response is ambiguous even if the mutation committed.
        response.once('close', () => {
          try { telemetry.lifecycle(operation, response.writableFinished ? response.statusCode : 499, performance.now() - start); }
          catch { /* Optional reporting must not affect account or call operations. */ }
        });
      }
    }
    if (application && await application(request, response)) return;
    let actor: import('./accounts/authorization').AuthenticatedIdentity | undefined;
    if (authority) {
      try { actor = await authority.authenticate(request); }
      catch (error) { reply(response, error instanceof RepositoryError && error.code === 'unauthenticated' ? 401 : 403, { error: 'Voice access denied.' }); return; }
    }
    if (request.url === '/api/realtime/sentence-hint') {
      if (authority && (!actor || !authority.authorizeSentenceHint)) { reply(response, 403, { error: 'Sentence help access denied.', reason: 'access-denied' }); return; }
      await sentenceHint(request, response, authority?.authorizeSentenceHint && actor
        ? (sessionId, language) => authority.authorizeSentenceHint!(actor!, sessionId, language) : undefined);
      return;
    }
    if (request.url === '/api/realtime/verb-writing') {
      if (authority && (!actor || !authority.authorizeVerbWriting)) { reply(response, 403, { error: 'Written practice access denied.' }); return; }
      await verbWriting(request, response, authority && actor
        ? (identity, language) => authority.authorizeVerbWriting!(actor!, identity, language) : undefined);
      return;
    }
    if (request.url === '/api/realtime/sentence-rewrite' || request.url === '/api/realtime/word-dictionary') {
      const rewriting = request.url === '/api/realtime/sentence-rewrite';
      const authorize = rewriting ? authority?.authorizeSentenceRewrite : authority?.authorizeWordDictionary;
      if (authority && (!actor || !authorize)) { reply(response, 403, { error: 'Written practice access denied.' }); return; }
      const handler = rewriting ? sentenceRewrite : wordDictionary;
      await handler(request, response, authority && actor
        ? (identity, language) => authorize!(actor!, identity, language) : undefined);
      return;
    }
    if (request.url === '/api/realtime/status' && request.method === 'GET') {
      const reason = !config.enabled ? 'disabled' : !config.apiKey ? 'missing-credentials' : 'ready';
      reply(response, 200, { enabled: reason === 'ready', reason, maxDurationSeconds: config.maxDurationSeconds,
        ...(reason === 'ready' && { dcid: LIVE_DATA_CHANNEL_ID }) }); return;
    }
    const ending = request.url === '/api/realtime/session/end';
    const events = request.url === '/api/realtime/session/events';
    const assessment = request.url === '/api/realtime/session/assessment';
    if (request.url === '/api/realtime/telemetry' && request.method === 'POST') {
      if (!request.headers.origin || !config.allowedOrigins.includes(request.headers.origin)
        || request.headers['sec-fetch-site'] === 'cross-site') { reply(response, 403, { error: 'Origin not allowed.' }); return; }
      if (!telemetry?.enabled) { reply(response, 404, { error: 'Tracing disabled.' }); return; }
      if (request.headers['content-type']?.split(';')[0] !== 'application/json') { reply(response, 415, { error: 'JSON required.' }); return; }
      try {
        const body = await readBody(request, 8192);
        if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 2
          || !('receipt' in body) || typeof body.receipt !== 'string' || !/^[a-f0-9]{64}$/.test(body.receipt)
          || !('report' in body || 'reports' in body)) { reply(response, 400, { error: 'Invalid telemetry.' }); return; }
        const reports = 'reports' in body ? body.reports : [body.report];
        if (!Array.isArray(reports) || !reports.length || reports.length > 8 || reports.some((value, i) => {
          const parsed = parseTelemetryReport(value);
          return !parsed || parsed.kind === 'session' && i !== reports.length - 1;
        })) { reply(response, 400, { error: 'Invalid telemetry.' }); return; }
        let result: ReturnType<PhoenixTelemetry['accept']> = 'accepted';
        for (const report of reports) {
          result = telemetry.accept(body.receipt, report);
          if (result === 'expired' || result === 'invalid') break;
        }
        reply(response, result === 'expired' ? 403 : result === 'invalid' ? 400 : 202, { accepted: result === 'accepted' || result === 'duplicate' });
      } catch { reply(response, 400, { error: 'Invalid telemetry.' }); }
      return;
    }
    const improvising = request.url === '/api/realtime/conversation';
    const situation = request.url === '/api/realtime/situation-speech';
    const reading = request.url === '/api/realtime/read-aloud';
    if (request.url !== '/api/realtime/session' && !ending && !events && !assessment && !situation && !reading && !improvising) { reply(response, 404, { error: 'Not found.' }); return; }
    if (request.method !== 'POST') { reply(response, 405, { error: 'POST required.' }); return; }
    if (!request.headers.origin || !config.allowedOrigins.includes(request.headers.origin)
      || request.headers['sec-fetch-site'] === 'cross-site') { reply(response, 403, { error: 'Origin not allowed.' }); return; }
    if (!config.enabled || !config.apiKey) { reply(response, 503, { error: 'Real voice is not enabled on this local server.' }); return; }
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') { reply(response, 415, { error: 'JSON required.' }); return; }
    if (Number(request.headers['content-length'] ?? 0) > 65536) { reply(response, 413, { error: 'Request too large.' }); return; }
    if (improvising) {
      if (!actor || !authority?.authorizeConversation) { reply(response, 403, { error: 'Practice access required.' }); return; }
      const input = parseConversationRequest(await readBody(request).catch(() => null));
      if (!input) { reply(response, 400, { error: 'Invalid conversation.' }); return; }
      const controller = new AbortController();
      response.once('close', () => controller.abort());
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
      try { await authority.authorizeConversation(actor); }
      catch { reply(response, 403, { error: 'Practice access denied.' }); return; }
      if (response.destroyed || request.aborted) return;
      const result = await conversation(actor.userId, input, signal).catch(() => undefined);
      if (result === 'busy') reply(response, 429, { error: 'Conversation busy.' });
      else if (!result) reply(response, signal.aborted ? 504 : 502, { error: 'Conversation unavailable.' });
      else reply(response, 200, result);
      return;
    }
    if (situation || reading) {
      if (!actor || !authority) { reply(response, 403, { error: 'Practice access required.' }); return; }
      const body = await readBody(request, 1024).catch(() => null);
      if (!body || typeof body !== 'object' || Array.isArray(body) || !('lineId' in body) || typeof body.lineId !== 'string'
        || ('voice' in body && !isTutorVoice(body.voice))) {
        reply(response, 400, { error: 'Invalid speech request.' }); return;
      }
      let script: LessonScript;
      if (situation) {
        const line = situationLines.get(body.lineId);
        if (!line || !('sessionId' in body) || typeof body.sessionId !== 'string'
          || Object.keys(body).length !== ('voice' in body ? 3 : 2)) {
          reply(response, 400, { error: 'A valid situation line is required.' }); return;
        }
        if (!authority.authorizeSituationSpeech) { reply(response, 403, { error: 'Practice access required.' }); return; }
        try { await authority.authorizeSituationSpeech(actor, body.sessionId, line.language); }
        catch { reply(response, 403, { error: 'Practice access denied.' }); return; }
        script = { line, ...('voice' in body && isTutorVoice(body.voice) && { voice: body.voice }) };
      } else {
        if (Object.keys(body).length !== 3 || !/^[a-f0-9]{64}$/.test(body.lineId)
          || !('voice' in body) || !isTutorVoice(body.voice)
          || !('speed' in body) || (body.speed !== 'normal' && body.speed !== 'slow')) {
          reply(response, 400, { error: 'A valid reading is required.' }); return;
        }
        if (!authority.authorizeReading) { reply(response, 403, { error: 'Practice access required.' }); return; }
        try { await authority.authorizeReading(actor); }
        catch { reply(response, 403, { error: 'Practice access denied.' }); return; }
        const { readingLines } = await import('./reading-lines');
        const line = readingLines.get(body.lineId);
        if (!line) { reply(response, 400, { error: 'Unknown course material.' }); return; }
        script = { line, voice: body.voice, speed: body.speed };
      }
      if (response.destroyed || request.aborted) return;
      if (speaking.has(actor.userId) || speaking.size >= 8) { reply(response, 429, { error: 'Voice is busy.' }); return; }
      speaking.add(actor.userId);
      const controller = new AbortController();
      response.once('close', () => controller.abort());
      try {
        await speakLine({ ...script, apiKey: config.apiKey, signal: controller.signal,
          write(audio) {
            if (response.destroyed || response.writableLength > 96000) throw new Error('Playback stopped.');
            if (!response.headersSent) response.writeHead(200, {
              'Content-Type': 'audio/pcm;rate=24000', 'Cache-Control': 'private, no-store, no-transform',
              'X-Content-Type-Options': 'nosniff', 'X-Accel-Buffering': 'no', 'X-Voice-Model': LIVE_MODEL,
              ...(script.voice && { 'X-Voice-Name': script.voice }),
            });
            response.write(audio);
          },
        });
        response.end();
      } catch {
        if (response.headersSent) response.destroy();
        else reply(response, 502, { error: 'Live speech unavailable.' });
      } finally { speaking.delete(actor.userId); }
      return;
    }
    if (ending || events || assessment) {
      try {
        const body = await readBody(request);
        if (typeof body !== 'object' || body === null || Array.isArray(body) || Object.keys(body).length !== (assessment ? 2 : 1)
          || (assessment && !('message' in body))
          || !('releaseToken' in body) || typeof body.releaseToken !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(body.releaseToken)) {
          reply(response, 400, { error: 'A valid session release token is required.' }); return;
        }
        const stored = authority && actor ? await authority.authorizeRelease(actor, body.releaseToken) : null;
        if (!ending) {
          // Recheck the active token after the asynchronous ownership lookup.
          // A durable receipt can release an older call but cannot send new work.
          if (!lease || lease.token !== body.releaseToken || !lease.assessment || lease.until <= Date.now()
            || (authority && (!stored || stored.state !== 'created' || stored.providerCallId !== `live:${lease.callId}`
              || stored.binding.tokenDigest !== lease.binding?.tokenDigest || actor?.userId !== lease.binding?.identity.userId))) {
            reply(response, 403, { error: 'An active owned voice session is required.' }); return;
          }
          if (events) { lease.assessment.subscribe(response); return; }
          const accepted = 'message' in body && lease.assessment.send(body.message);
          reply(response, accepted ? 202 : 400, { accepted }); return;
        }
        if (stored && lease?.token !== body.releaseToken) {
          // A restart or expired lease can leave an owned receipt behind a newer call.
          // Never replace the active lease or use its provider ID for this release.
          if (stored.state === 'ended' || stored.state === 'rejected') { reply(response, 200, { ended: true }); return; }
          const ref = stored.providerCallId && decodeReceipt(stored.providerCallId);
          if (!ref || ref.callId === lease?.callId) {
            reply(response, 409, { error: 'The previous call still needs reconciliation.' }); return;
          }
          const restored: Lease = { token: body.releaseToken, until: 0, ...ref, binding: stored.binding };
          const ended = await endSession(restored, true);
          reply(response, ended ? 200 : 502, ended ? { ended: true } : { error: 'The previous call could not be closed.' }); return;
        }
        if (!lease) { reply(response, 200, { ended: true }); return; }
        if (lease.token !== body.releaseToken) { reply(response, 403, { error: 'Session release token does not match.' }); return; }
        const ended = await endSession(lease);
        reply(response, ended ? 200 : 502, ended ? { ended: true } : { error: 'The previous voice call could not be closed. Please retry.' });
      } catch (error) { reply(response, error instanceof RepositoryError && error.code === 'forbidden' ? 403 : 400, { error: 'A valid owned session release token is required.' }); }
      return;
    }
    // A new explicit start may wait for an already requested hangup, but it may
    // never bypass a current lease or automatically retry paid session creation.
    const pendingClose = lease && closing.get(lease.token);
    if (pendingClose) await pendingClose;
    const previous = lease;
    try {
      if (previous?.binding && authority && await authority.isEnded(previous.binding) && lease === previous) {
        lease = null;
        void stopCapture(previous);
      }
    }
    catch { reply(response, 503, { error: 'Previous call status could not be confirmed.' }); return; }
    if (pending || (lease && Date.now() < lease.until)) { reply(response, 429, { error: 'A local voice session is already active. Close it before opening another.' }); return; }
    pending = true;
    let disconnected = false;
    let created: Lease | null = null;
    const disconnect = () => {
      if (response.writableEnded) return;
      disconnected = true;
      // The setup task owns hangup after the durable receipt settles. An
      // independent hangup here could overtake the in-flight created write.
    };
    response.on('close', disconnect);
    let sessionTrace: SessionTrace | undefined;
    let setupComplete = false;
    try {
      const body = await readBody(request);
      const voice = body && typeof body === 'object' && 'voice' in body ? body.voice : 'calandria';
      const task = body && typeof body === 'object' && 'lesson' in body ? resolveLiveLesson(body.lesson) : undefined;
      if (typeof body !== 'object' || body === null || Array.isArray(body)
        || Object.keys(body).length !== (authority ? 2 : 1) + ('dcid' in body ? 1 : 0) + ('voice' in body ? 1 : 0) + (task ? 1 : 0)
        || ('lesson' in body && !task)
        || ('dcid' in body && body.dcid !== LIVE_DATA_CHANNEL_ID)
        || !isTutorVoice(voice)
        || (authority && !('segment' in body)) || !('sdp' in body) || typeof body.sdp !== 'string'
        || body.sdp.length < 5 || body.sdp.length > 60000 || !body.sdp.startsWith('v=0')) {
        reply(response, 400, { error: 'A valid SDP offer is required.' }); return;
      }
      if (disconnected) return;
      sessionTrace = telemetry?.open(config.model, config.maxDurationSeconds, false, config.assessmentModel);
      // Reserve before dispatch: a timeout can hide a successful paid call.
      // Only a definitive provider rejection or confirmed hangup releases it.
      created = { token: randomUUID(), until: Date.now() + config.maxDurationSeconds * 1000, callId: null, live: true };
      if (authority && actor) created.binding = await authority.reserve(actor, 'segment' in body ? body.segment : undefined, created.token);
      if (created.binding?.language && task && created.binding.language !== contextLanguage(task)) {
        await authority!.rejected(created.binding);
        sessionTrace?.setup('failed'); sessionTrace?.end('failed'); setupComplete = true;
        reply(response, 409, { error: 'Lesson language mismatch.' }); return;
      }
      // Reservation may wait for database locks after the browser has gone away.
      // No provider request has been sent, so release that reservation explicitly.
      if (disconnected || response.destroyed || request.aborted) {
        if (created.binding) await authority!.rejected(created.binding);
        return;
      }
      if (lease) void stopCapture(lease);
      lease = created;
      const upstream = await fetcher('https://api.openai.com/v1/live/sessions', {
        method: 'POST', headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: providerSession(config, created.binding?.language ?? (task ? contextLanguage(task) : 'en'), voice, task),
          transport: { type: 'webrtc', sdp: body.sdp, ...('dcid' in body && { dcid: LIVE_DATA_CHANNEL_ID }) } }),
        // Keep the bounded exchange alive after a browser disconnect so its
        // call receipt can be hung up instead of losing an already-created call.
        signal: AbortSignal.timeout(15000),
      });
      if (!upstream.ok) {
        if (created.binding) await authority!.rejected(created.binding);
        if (lease === created) lease = null;
        const failure = await providerStartupFailure(upstream);
        sessionTrace?.setup('failed', upstream.status, failure); sessionTrace?.end('failed'); setupComplete = true;
        reply(response, 502, { error: 'The voice provider could not create a session.', failure }); return;
      }
      // A successful upstream exchange may already incur cost, even if its body is invalid.
      const result = await readBoundedJson(upstream, 131072).catch(() => null);
      const session = result && typeof result === 'object' && 'session' in result ? result.session : null;
      const transport = result && typeof result === 'object' && 'transport' in result ? result.transport : null;
      created.callId = session && typeof session === 'object' && 'id' in session && validId(session.id) ? session.id : null;
      // Unlike Realtime, Live returns the ID inside its JSON answer. Persist it
      // independently of SDP validation so a malformed answer can still be closed.
      if (created.binding && created.callId) await authority!.created(created.binding, `live:${created.callId}`);
      const sdp = transport && typeof transport === 'object' && 'type' in transport && transport.type === 'webrtc'
        && 'sdp' in transport ? transport.sdp : null;
      // Some SDP answers only carry the ID. The browser independently requires
      // the resolved model on session.started before it can open playback.
      const wrongModel = session && typeof session === 'object' && 'model' in session && session.model !== LIVE_MODEL;
      if (disconnected || wrongModel || typeof sdp !== 'string' || sdp.length > 60000 || !sdp.startsWith('v=0') || !created.callId) {
        if (created.callId) await endSession(created);
        sessionTrace?.setup('failed'); sessionTrace?.end('failed'); setupComplete = true;
        reply(response, 502, { error: 'The voice provider returned an invalid session.' }); return;
      }
      if (capture && created.binding) {
        try { created.capture = capture.start(created.binding, created.callId); }
        catch { telemetry?.captureGap(created.binding.segment); }
      }
      created.assessment = startAssessment({ apiKey: config.apiKey, callId: created.callId,
        ...(created.binding?.language && { language: created.binding.language }),
        model: config.assessmentModel ?? 'gpt-realtime-2.1', maxDurationSeconds: config.maxDurationSeconds,
        ...(created.capture?.observe ? { observe: created.capture.observe } : {}) });
      const active = created;
      // A suspended phone may never run its own timer or deliver a release.
      // Close the paid session as well as both server-side sockets at expiry.
      active.timer = setTimeout(() => {
        void endSession(active).then(ended => { if (!ended) void stopCapture(active); });
      }, Math.max(0, active.until - Date.now())).unref();
      sessionTrace?.setup('completed', upstream.status); setupComplete = true;
      reply(response, 200, { sdp, provider: 'live', maxDurationSeconds: config.maxDurationSeconds,
        releaseToken: created.token, ...(sessionTrace ? { telemetryReceipt: sessionTrace.receipt, telemetryBatch: true } : {}) });
    } catch (error) {
      // A successful call whose SDP cannot be read never reaches the browser.
      // Use its validated receipt to close it; an unconfirmed hangup keeps the lease.
      if (created?.callId) await endSession(created);
      const malformed = error instanceof SyntaxError;
      const status = error instanceof RepositoryError ? ({ unauthenticated: 401, forbidden: 403, 'not-found': 404, conflict: 409, 'invalid-input': 400, 'policy-unresolved': 503 } as const)[error.code] : malformed ? 400 : 502;
      reply(response, status, { error: malformed ? 'Malformed JSON.' : 'The voice session could not be started. No provider details are logged.' });
    } finally {
      if (!setupComplete) { sessionTrace?.setup('failed'); sessionTrace?.end('failed'); }
      pending = false; response.off('close', disconnect); }
  });
  server.once('close', () => { if (lease) void stopCapture(lease); });
  return server;
}
