import { isObject } from './protocol';
import type { Operation, Outcome, PlaybackEnd, PlaybackPath, PlaybackReport, TelemetryReport, TokenUsage } from './telemetry-schema';

type InboundAudio = {
  packetsReceived?: number; packetsLost?: number; concealedSamples?: number; jitter?: number;
};
export interface PlaybackObserver {
  (event: 'signal' | PlaybackEnd): void;
  inbound?(stats: InboundAudio): void;
}

// Only retain numeric observations within one open speaker window. Browser
// counters are cumulative, optional and can reset when the track changes.
function reception(report: PlaybackReport) {
  const first: InboundAudio = {};
  return (stats: InboundAudio) => {
    for (const key of ['packetsReceived', 'packetsLost', 'concealedSamples'] as const) {
      const current = stats[key];
      if (current === undefined || !Number.isSafeInteger(current) || current < 0) continue;
      const start = first[key];
      if (start === undefined || current < start) {
        first[key] = current;
        delete report[key];
      } else if (current - start <= 100_000_000) report[key] = current - start;
    }
    if (typeof stats.jitter === 'number' && stats.jitter >= 0 && stats.jitter <= 600) {
      report.maxJitterMs = Math.max(report.maxJitterMs ?? 0, stats.jitter * 1000);
    }
  };
}
interface Pending { sequence: number; operation: Operation; startedAt: number; firstOutputMs?: number; responseId?: string; timer: ReturnType<typeof setTimeout> }
export interface RealtimeTelemetry {
  start(id: string, operation: Operation): void;
  receive(raw: string): void;
  observe(event: Record<string, unknown>): void;
  connection(outcome: Outcome, durationMs: number, modelVerified: boolean, bufferAvailable: boolean): void;
  turn(phase: 'start' | 'stop' | 'reset'): void;
  playback(path: PlaybackPath, buffered: boolean, holdMs?: number): PlaybackObserver | undefined;
  close(outcome: Outcome): void;
  flush(): Promise<void>;
}
/** Only allowlisted numeric metrics leave this module. Provider content is never relayed. */
export function createRealtimeTelemetry(options: { endpoint: string; receipt: string; fetch: typeof fetch; now?: () => number; batch?: boolean }): RealtimeTelemetry {
  const pending = new Map<string, Pending>();
  const seen = new Set<string>();
  const queue: TelemetryReport[] = [];
  const now = options.now ?? (() => performance.now());
  let sequence = 0; let closed = false; let sending: Promise<void> | undefined;
  let batchTimer: ReturnType<typeof setTimeout> | undefined;
  let reportedConnection = false;
  let learner: { startedAt: number; stoppedAt?: number } | undefined;
  let activePlayback: PlaybackObserver | undefined;
  const bounded = (ms: number) => Math.max(0, Math.min(600_000, ms));
  const elapsed = (entry: Pending) => bounded(now() - entry.startedAt);
  function pump() {
    clearTimeout(batchTimer);
    batchTimer = undefined;
    if (sending || !queue.length) return;
    sending = (async () => {
      while (queue.length) {
        const reports = queue.splice(0, options.batch ? 8 : 1);
        const payload = reports.length === 1 ? { report: reports[0] } : { reports };
        try {
          await options.fetch(options.endpoint, { method: 'POST', credentials: 'same-origin', keepalive: true,
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ receipt: options.receipt, ...payload }),
            signal: AbortSignal.timeout(2500) });
        } catch { /* Bounded, best-effort telemetry never changes learning or reconnects voice. */ }
      }
    })().finally(() => { sending = undefined; if (queue.length) pump(); });
  }
  function enqueue(report: TelemetryReport) {
    if (queue.length >= 64) {
      if (report.kind !== 'session') return;
      queue.shift();
    }
    queue.push(report);
    if (!options.batch || report.kind === 'session' || queue.length >= 8) pump();
    else if (!sending) batchTimer ??= setTimeout(pump, 250);
  }
  function finish(id: string, outcome: Outcome, usage?: TokenUsage) {
    const entry = pending.get(id); if (!entry) return;
    clearTimeout(entry.timer); pending.delete(id);
    enqueue({ kind: 'response', sequence: entry.sequence, operation: entry.operation, outcome, durationMs: elapsed(entry),
      ...(entry.firstOutputMs === undefined ? {} : { firstOutputMs: entry.firstOutputMs }), ...(usage ? { usage } : {}) });
  }
  const telemetry: RealtimeTelemetry = {
    connection(outcome, durationMs, modelVerified, bufferAvailable) {
      if (closed || reportedConnection || sequence >= 512) return;
      reportedConnection = true;
      enqueue({ kind: 'connection', sequence: ++sequence, outcome, durationMs: bounded(durationMs), modelVerified, bufferAvailable });
    },
    turn(phase) {
      if (closed) return;
      if (phase === 'reset') learner = undefined;
      else if (phase === 'start') learner = { startedAt: now() };
      else if (learner) learner.stoppedAt ??= now();
    },
    playback(path, buffered, holdMs) {
      if (closed || sequence >= 512) return;
      activePlayback?.('replaced');
      // Both clocks are local to the same adapter. A provider caption's media
      // timestamp cannot be subtracted from the assessor's speech-stop event.
      const turn = learner;
      learner = undefined;
      const opened = now();
      const report: PlaybackReport = { kind: 'turn', sequence: ++sequence, outcome: 'completed', path, buffered,
        durationMs: turn ? bounded(opened - turn.startedAt) : 0,
        ...(turn && (turn.stoppedAt === undefined ? { beforeVadStop: true } : { vadToPlaybackMs: bounded(opened - turn.stoppedAt) })),
        ...(buffered && holdMs !== undefined ? { holdMs } : {}) };
      // Reuse the existing WebRTC sampler and send just one report at the end.
      const sample = reception(report);
      const observe: PlaybackObserver = event => {
        if (activePlayback !== observe) return;
        const elapsedMs = bounded(now() - opened);
        if (event === 'signal') {
          report.gateToSignalMs ??= elapsedMs;
          report.signalSpanMs = elapsedMs - report.gateToSignalMs;
          return;
        }
        activePlayback = undefined;
        report.openMs = elapsedMs;
        report.endReason = event;
        enqueue(report);
      };
      observe.inbound = stats => { if (activePlayback === observe) sample(stats); };
      activePlayback = observe;
      return observe;
    },
    start(id, operation) {
      if (closed || id.length > 256 || seen.has(id) || pending.size >= 16 || sequence >= 512) return;
      seen.add(id);
      pending.set(id, { sequence: ++sequence, operation, startedAt: now(),
        timer: setTimeout(() => finish(id, 'timeout'), operation === 'transcription' ? 600_000 : 20_000) });
    },
    receive(raw) {
      if (closed || raw.length > 1_000_000) return;
      let event: unknown; try { event = JSON.parse(raw); } catch { return; }
      if (isObject(event)) telemetry.observe(event);
    },
    observe(event) {
      if (closed || typeof event.type !== 'string') return;
      if (event.type === 'input_audio_buffer.speech_started' && typeof event.item_id === 'string') {
        telemetry.start(`audio:${event.item_id}`, 'transcription'); return;
      }
      if (event.type === 'input_audio_buffer.speech_stopped' && typeof event.item_id === 'string') {
        const id = `audio:${event.item_id}`; const entry = pending.get(id);
        if (entry) { clearTimeout(entry.timer); entry.timer = setTimeout(() => finish(id, 'timeout'), 20_000); }
        return;
      }
      if (typeof event.type === 'string' && ['conversation.item.input_audio_transcription.completed', 'conversation.item.input_audio_transcription.failed'].includes(event.type)
        && typeof event.item_id === 'string') {
        finish(`audio:${event.item_id}`, event.type.endsWith('completed') ? 'completed' : 'failed', usageFrom(event.usage)); return;
      }
      if (event.type === 'response.created' && isObject(event.response) && isObject(event.response.metadata)) {
        const id = event.response.metadata.request_id;
        if (typeof id === 'string' && typeof event.response.id === 'string' && event.response.id.length <= 256) {
          const entry = pending.get(id); if (entry && entry.responseId === undefined) entry.responseId = event.response.id;
        }
      } else if (event.type === 'response.done' && isObject(event.response) && isObject(event.response.metadata)) {
        const id = event.response.metadata.request_id;
        const entry = typeof id === 'string' ? pending.get(id) : undefined;
        if (!entry || typeof id !== 'string' || typeof event.response.id !== 'string'
          || entry.responseId !== undefined && entry.responseId !== event.response.id) return;
        const status = event.response.status;
        if (status !== 'completed' && status !== 'failed' && status !== 'cancelled' && status !== 'incomplete') return;
        finish(id, status, usageFrom(event.response.usage));
      } else if (['response.output_text.delta', 'response.text.delta', 'response.output_audio.delta', 'response.audio.delta'].includes(String(event.type))) {
        for (const entry of pending.values()) if (entry.responseId === event.response_id && entry.responseId !== undefined && entry.firstOutputMs === undefined) entry.firstOutputMs = elapsed(entry);
      }
    },
    close(outcome) {
      if (closed) return; closed = true;
      activePlayback?.('session');
      const finalOutcome = pending.size > 0 && outcome === 'completed' ? 'incomplete' : outcome;
      for (const id of pending.keys()) finish(id, 'incomplete');
      enqueue({ kind: 'session', outcome: finalOutcome });
    },
    async flush() { pump(); while (sending) await sending; },
  };
  return telemetry;
}
function usageFrom(value: unknown): TokenUsage | undefined {
  if (!isObject(value)) return undefined;
  const usage: TokenUsage = {};
  function add(key: keyof TokenUsage, val: unknown) {
    if (typeof val === 'number' && Number.isSafeInteger(val) && val >= 0 && val <= 100_000_000) usage[key] = val;
  }
  add('inputTokens', value.input_tokens); add('outputTokens', value.output_tokens); add('totalTokens', value.total_tokens);
  if (isObject(value.input_token_details)) {
    add('cachedInputTokens', value.input_token_details.cached_tokens);
    add('inputAudioTokens', value.input_token_details.audio_tokens); add('inputTextTokens', value.input_token_details.text_tokens);
    if (isObject(value.input_token_details.cached_tokens_details)) {
      add('cachedInputAudioTokens', value.input_token_details.cached_tokens_details.audio_tokens);
      add('cachedInputTextTokens', value.input_token_details.cached_tokens_details.text_tokens);
    }
  }
  if (isObject(value.output_token_details)) {
    add('outputAudioTokens', value.output_token_details.audio_tokens); add('outputTextTokens', value.output_token_details.text_tokens);
  }
  return Object.keys(usage).length ? usage : undefined;
}
