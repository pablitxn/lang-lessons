import type { ServerResponse } from 'node:http';
import { lessonRequest } from './lesson-request';
import WebSocket from 'ws';
import { explanationObservation, oralAssessment } from './oral-assessment';
import type { LearningLanguage } from '../src/contracts';
import { TIMING } from '../src/contracts/settings';
import { RESULT_FUNCTION } from '../src/voice/lesson-result';

export interface LiveAssessment {
  subscribe(response: ServerResponse): void;
  send(message: unknown): boolean;
  stop(): void;
}

interface Socket {
  readonly bufferedAmount: number;
  on(event: 'open' | 'error' | 'close', listener: () => void): unknown;
  on(event: 'message', listener: (raw: unknown) => void): unknown;
  send(data: string): void;
  terminate(): void;
}
type Connect = (url: string, options: WebSocket.ClientOptions) => Socket;
interface AssessmentOptions {
  apiKey: string;
  callId: string;
  model: string;
  maxDurationSeconds: number;
  language?: LearningLanguage;
  observe?: (raw: unknown) => void;
}
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(v);
type Decode = NonNullable<ReturnType<typeof oralAssessment>>['decode'];
type Observation = ReturnType<typeof explanationObservation> | null;
interface AudioItem { committed?: boolean; observation?: Observation; used?: boolean }
interface Pending {
  responseId?: string;
  cancelled?: boolean;
  decode?: Decode;
  explanation?: AudioItem;
  release?: (observation: Observation) => void;
  deadline: number;
  timer: NodeJS.Timeout;
}
/** Never forward audio, assistant preambles, provider errors, or arbitrary
 * provider fields. Malformed or duplicate calls invalidate the entire result. */
function resultArguments(value: unknown) {
  if (!Array.isArray(value)) return;
  let raw: string | undefined;
  for (const item of value) {
    if (!record(item)) return;
    if (item.type === 'message' && item.role === 'assistant' && Array.isArray(item.content)
      && item.content.every(part => record(part) && (part.type === 'text' || part.type === 'output_text')
        && typeof part.text === 'string' && part.text.length <= 20000)) continue;
    if (item.type !== 'function_call' || item.name !== RESULT_FUNCTION || typeof item.arguments !== 'string'
      || item.arguments.length > 20000 || raw !== undefined) return;
    raw = item.arguments;
  }
  return raw;
}
function usage(value: unknown) {
  const counts = (v: unknown, fields: string[]) => Object.fromEntries(fields.flatMap(field => {
    const n = record(v) ? v[field] : null;
    return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 100_000_000 ? [[field, n]] : [];
  }));
  if (!record(value)) return;
  const parts = ['audio_tokens', 'text_tokens'];
  return { ...counts(value, ['input_tokens', 'output_tokens', 'total_tokens']),
    input_token_details: counts(value.input_token_details, [...parts, 'cached_tokens']),
    output_token_details: counts(value.output_token_details, parts) };
}

/** A single Live sideband mirrors caller audio into an independent assessor.
 * Both sockets belong to this lease. No retries, disk writes or browser audio. */
export function createLiveAssessment(options: AssessmentOptions,
  connect: Connect = (url, config) => new WebSocket(url, config)): LiveAssessment {
  const { callId, apiKey, model, maxDurationSeconds } = options;
  if (!id(callId) || !apiKey || !/^gpt-realtime(?:-[a-zA-Z0-9.]+)*$/.test(model)
    || !Number.isInteger(maxDurationSeconds) || maxDurationSeconds < 1
    || maxDurationSeconds > TIMING.maxVoiceSessionSeconds) throw new Error('Invalid assessment configuration.');
  const socketOptions = { headers: { Authorization: `Bearer ${apiKey}` }, maxPayload: 262144,
    handshakeTimeout: 10000, followRedirects: false, perMessageDeflate: false };
  const sockets: Socket[] = [];
  const startup: string[] = [];
  const backlog: string[] = [];
  const items = new Map<string, AudioItem>();
  const pending = new Map<string, Pending>();
  const requests = new Set<string>();
  const completed = new Set<string>();
  const cancellations = new Set<string>();
  let stream: ServerResponse | undefined;
  let stopped = false, configured = false, attached = false, blocked = false;
  let startupBytes = 0, backlogBytes = 0;
  const lifetime = setTimeout(stop, maxDurationSeconds * 1000).unref();
  const startupTimeout = setTimeout(fail, 15000).unref();
  const heartbeat = setInterval(() => { if (stream && !blocked) publish(); }, 15000).unref();

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(lifetime); clearTimeout(startupTimeout); clearInterval(heartbeat);
    for (const entry of pending.values()) clearTimeout(entry.timer);
    pending.clear(); items.clear(); startup.length = 0; backlog.length = 0;
    for (const socket of sockets) socket.terminate();
    if (stream && !stream.destroyed && !stream.writableEnded) stream.end();
    stream = undefined;
  }
  function fail() {
    if (stopped) return;
    if (stream && !stream.destroyed && !stream.writableEnded) stream.end('{"type":"error"}\n');
    stop();
  }
  function checkReady() {
    if (stream && attached && configured) clearTimeout(startupTimeout);
  }
  function flush() {
    blocked = false;
    while (stream && !stopped && backlog.length) {
      const line = backlog.shift()!;
      backlogBytes -= Buffer.byteLength(line);
      if (!stream.write(line)) {
        blocked = true;
        stream.once('drain', flush);
        break;
      }
    }
  }
  function publish(event?: object) {
    const line = event ? JSON.stringify(event) + '\n' : '\n';
    backlogBytes += Buffer.byteLength(line);
    if (backlogBytes > 131072 || backlog.length >= 128) { fail(); return; }
    backlog.push(line);
    if (!blocked) flush();
  }
  function subscribe(response: ServerResponse) {
    if (stream || stopped) {
      response.writeHead(stopped ? 503 : 409, { 'Cache-Control': 'no-store' }); response.end(); return;
    }
    if (response.destroyed || response.writableEnded) { stop(); return; }
    stream = response;
    response.once('close', stop); response.once('error', stop);
    response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform', 'X-Content-Type-Options': 'nosniff', 'X-Accel-Buffering': 'no' });
    response.flushHeaders();
    checkReady(); flush();
  }
  function open(url: string, receive: (event: Record<string, unknown>, raw: unknown) => void) {
    const socket = connect(url, socketOptions);
    sockets.push(socket);
    socket.on('error', fail);
    socket.on('close', fail);
    socket.on('message', raw => {
      if (stopped) return;
      try {
        if (!(typeof raw === 'string' || Buffer.isBuffer(raw)) || Buffer.byteLength(raw) > socketOptions.maxPayload) return fail();
        const event: unknown = JSON.parse(raw.toString());
        if (!record(event) || typeof event.type !== 'string') return fail();
        receive(event, raw);
      } catch { fail(); }
    });
    return socket;
  }
  let assessor: Socket;
  function forward(frame: object) {
    const data = JSON.stringify(frame);
    if (!configured) {
      // Include the Live attachment replay window while waiting for session.updated.
      startupBytes += Buffer.byteLength(data);
      if (startupBytes > 524288 || startup.length >= 1024) return fail();
      startup.push(data);
    } else {
      if (assessor.bufferedAmount > 524288) return fail();
      assessor.send(data);
    }
  }
  function liveEvent(event: Record<string, unknown>, raw: unknown) {
    if (event.type === 'session.input_audio.append') {
      const audio = event.audio;
      if (typeof audio !== 'string' || !audio.length || audio.length % 4 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(audio)
        || Buffer.byteLength(audio, 'base64') % 2) return fail();
      forward({ type: 'input_audio_buffer.append', audio });
    } else if (event.type !== 'session.output_audio.delta') {
      try { options.observe?.(raw); } catch { /* Optional observation cannot affect the call. */ }
      if (event.type === 'session.closed') stop();
    }
  }
  function finish(requestId: string, entry: Pending, status: string, raw: string | undefined, counts: ReturnType<typeof usage>) {
    const { decode, explanation } = entry;
    const hasAudio = (counts?.input_token_details.audio_tokens ?? 0) > 0;
    const result = raw && decode ? decode(raw, explanation && !hasAudio ? null : explanation?.observation) : undefined;
    function deliver(verdict: ReturnType<Decode>) {
      if (stopped || pending.get(requestId) !== entry) return;
      clearTimeout(entry.timer);
      pending.delete(requestId);
      const args = decode ? JSON.stringify(verdict) : raw;
      const output = args && !entry.cancelled ? [{ type: 'function_call', name: RESULT_FUNCTION, arguments: args }] : [];
      publish({ type: 'response.done', response: { id: entry.responseId, metadata: { request_id: requestId },
        status: entry.cancelled ? 'cancelled' : status, output, usage: counts } });
    }
    // Only positive explanation evidence needs the second observation. Keep
    // the bounded tool call in its existing pending slot, never the ASR text.
    if (explanation && explanation.observation === undefined && decode && raw && !entry.cancelled
      && status === 'completed' && hasAudio
      && result?.intent === 'practice' && result.results.some(r => record(r) && r.status === 'accepted' && r.audioClear === true)) {
      const now = performance.now();
      const wait = Math.max(0, Math.min(650, entry.deadline - now));
      const deadline = now + wait;
      entry.release = observation => deliver(decode(raw, performance.now() < deadline ? observation : null));
      entry.timer = setTimeout(() => entry.release?.(null), wait).unref();
    } else deliver(result);
  }
  function assessmentEvent(event: Record<string, unknown>) {
    const { type, item_id: itemId, response, error } = event;
    if (type === 'session.updated' && !configured) {
      configured = true;
      for (const data of startup) assessor.send(data);
      startup.length = 0; checkReady(); return;
    }
    if (type === 'error') {
      if (record(error) && error.code === 'response_cancel_not_active' && id(error.event_id)
        && cancellations.delete(error.event_id)) return;
      return fail();
    }
    if (!configured) return;
    const item = id(itemId) ? items.get(itemId) : undefined;
    if (type === 'input_audio_buffer.speech_started' && id(itemId) && !item) {
      items.set(itemId, {});
      if (items.size > 100) items.delete(items.keys().next().value!);
      publish({ type, item_id: itemId });
    } else if (type === 'input_audio_buffer.speech_stopped' && item) {
      publish({ type, item_id: itemId });
    } else if (type === 'input_audio_buffer.committed' && item && !item.committed) {
      // Analysis of the original audio can overlap ASR. A later transcript
      // still belongs to this item even after its one assessment was submitted.
      item.committed = true;
      publish({ type, item_id: itemId });
    } else if ((type === 'conversation.item.input_audio_transcription.completed'
      || type === 'conversation.item.input_audio_transcription.failed') && item && item.observation === undefined) {
      const transcript = type.endsWith('completed') && typeof event.transcript === 'string' ? event.transcript.slice(0, 4000) : '';
      item.observation = /\p{L}/u.test(transcript) ? explanationObservation(transcript, options.language) : null;
      publish({ type, item_id: itemId, transcript, usage: usage(event.usage) });
      for (const entry of pending.values()) if (entry.explanation === item) entry.release?.(item.observation);
    } else if ((type === 'response.created' || type === 'response.done') && record(response)
      && record(response.metadata) && id(response.metadata.request_id) && id(response.id)) {
      const requestId = response.metadata.request_id;
      const current = pending.get(requestId);
      if (!current || completed.has(response.id) || current.responseId && current.responseId !== response.id
        || [...pending.values()].some(entry => entry !== current && entry.responseId === response.id)) return;
      const base = { id: response.id, metadata: { request_id: requestId } };
      if (type === 'response.created') {
        current.responseId = response.id;
        publish({ type, response: base });
      } else {
        completed.add(response.id);
        current.responseId = response.id;
        clearTimeout(current.timer);
        const status = response.status === 'completed' || response.status === 'cancelled'
          || response.status === 'incomplete' ? response.status : 'failed';
        finish(requestId, current, status, resultArguments(response.output), usage(response.usage));
      }
    }
  }
  function send(message: unknown) {
    if (stopped || !record(message)) return false;
    try {
      if (Buffer.byteLength(JSON.stringify(message)) > 32768) return false;
      if (message.type === 'response.cancel') {
        const { response_id, event_id } = message;
        if (!id(response_id) || !id(event_id) || !/^c\d+$/.test(event_id) || Object.keys(message).length !== 3) return false;
        const entry = [...pending.values()].find(item => item.responseId === response_id);
        if (!entry) return completed.has(response_id);
        if (entry.cancelled) return true;
        entry.cancelled = true;
        if (entry.release) { entry.release(null); return true; }
        cancellations.add(event_id);
        forward({ type: 'response.cancel', response_id, event_id });
      } else {
        if (pending.size >= 8 || requests.size >= 512) return false;
        const accepted = message.type === 'lesson.assess' ? oralAssessment(message, options.language)
          : message.type === 'lesson.request' ? lessonRequest(message, options.language) : undefined;
        if (!accepted || requests.has(accepted.requestId)) return false;
        const item = accepted.audioId ? items.get(accepted.audioId) : undefined;
        if (accepted.audioId) {
          if (!item || item.used || !(item.committed || item.observation)) return false;
          item.used = true;
        }
        requests.add(accepted.requestId);
        pending.set(accepted.requestId, { timer: setTimeout(fail, 20000).unref(), deadline: performance.now() + 20000,
          ...('decode' in accepted && { decode: accepted.decode }),
          ...('explanation' in accepted && accepted.explanation && item && { explanation: item }) });
        forward(accepted.command);
      }
      return !stopped;
    } catch { fail(); return false; }
  }
  try {
    const live = open(`wss://api.openai.com/v1/live/sessions/${callId}/attach`, liveEvent);
    live.on('open', () => { attached = true; checkReady(); });
    assessor = open(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`, assessmentEvent);
    assessor.on('open', () => {
      if (stopped) return;
      try {
        assessor.send(JSON.stringify({ type: 'session.update', session: { type: 'realtime',
          ...(model.startsWith('gpt-realtime-2') ? { reasoning: { effort: 'minimal' } } : {}),
          instructions: 'Only report lesson results through the required function. Do not speak.',
          audio: { input: { format: { type: 'audio/pcm', rate: 24000 },
            transcription: { model: 'gpt-4o-mini-transcribe' },
            turn_detection: { type: 'server_vad', create_response: false, interrupt_response: false,
              prefix_padding_ms: 300, silence_duration_ms: 380 } } },
        } }));
      } catch { fail(); }
    });
  } catch { stop(); throw new Error('Assessment connection unavailable.'); }
  return { stop, subscribe, send };
}
