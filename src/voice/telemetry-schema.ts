/** Content-free telemetry contract. This is transport metadata, never learning evidence. */
export const OPERATIONS = ['assessment', 'hint', 'question', 'speak', 'transcription'] as const;
export const OUTCOMES = ['completed', 'failed', 'cancelled', 'incomplete', 'timeout'] as const;
const PLAYBACK_PATHS = ['discussion', 'preview', 'directed', 'hint'] as const;
const PLAYBACK_ENDS = ['quiet', 'speech', 'new-input', 'content', 'script-mismatch', 'interrupt', 'replaced', 'session'] as const;
export const TOKEN_FIELDS = ['inputTokens', 'outputTokens', 'totalTokens', 'cachedInputTokens',
  'inputAudioTokens', 'inputTextTokens', 'outputAudioTokens', 'outputTextTokens',
  'cachedInputAudioTokens', 'cachedInputTextTokens'] as const;
export type Operation = typeof OPERATIONS[number];
export type Outcome = typeof OUTCOMES[number];
export type PlaybackPath = typeof PLAYBACK_PATHS[number];
export type PlaybackEnd = typeof PLAYBACK_ENDS[number];
export type TokenUsage = Partial<Record<typeof TOKEN_FIELDS[number], number>>;
type TimedReport = { sequence: number; outcome: Outcome; durationMs: number };
export type PlaybackReport = TimedReport & {
  kind: 'turn'; path: PlaybackPath; buffered: boolean;
  vadToPlaybackMs?: number; beforeVadStop?: boolean; holdMs?: number; gateToSignalMs?: number;
  openMs?: number; endReason?: PlaybackEnd; signalSpanMs?: number;
  packetsReceived?: number; packetsLost?: number; concealedSamples?: number; maxJitterMs?: number;
};
export type ConnectionReport = TimedReport & {
  kind: 'connection'; modelVerified: boolean; bufferAvailable: boolean;
};
type ResponseReport = TimedReport & {
  kind: 'response'; operation: Operation; firstOutputMs?: number; usage?: TokenUsage;
};
export type TelemetryReport = { kind: 'session'; outcome: Outcome } | ResponseReport | PlaybackReport | ConnectionReport;
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000;
const duration = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 600_000;
const timingFields = ['kind', 'sequence', 'outcome', 'durationMs'];
const fields = {
  connection: [...timingFields, 'modelVerified', 'bufferAvailable'],
  turn: [...timingFields, 'path', 'buffered', 'vadToPlaybackMs', 'beforeVadStop', 'holdMs', 'gateToSignalMs',
    'openMs', 'endReason', 'signalSpanMs', 'packetsReceived', 'packetsLost', 'concealedSamples', 'maxJitterMs'],
  response: [...timingFields, 'operation', 'firstOutputMs', 'usage'],
};
export function parseTelemetryReport(value: unknown): TelemetryReport | null {
  if (!object(value) || !OUTCOMES.includes(value.outcome as Outcome)) return null;
  if (value.kind === 'session') return Object.keys(value).every(key => ['kind', 'outcome'].includes(key)) ? value as TelemetryReport : null;
  const { kind } = value;
  if ((kind !== 'connection' && kind !== 'turn' && kind !== 'response')
    || !Object.keys(value).every(key => fields[kind].includes(key))
    || !Number.isInteger(value.sequence) || Number(value.sequence) < 1 || Number(value.sequence) > 512 || !duration(value.durationMs)) return null;
  if (kind === 'connection') {
    if (typeof value.modelVerified !== 'boolean' || typeof value.bufferAvailable !== 'boolean') return null;
    return value as ConnectionReport;
  }
  if (kind === 'turn') {
    if (!PLAYBACK_PATHS.includes(value.path as PlaybackPath) || typeof value.buffered !== 'boolean') return null;
    if ('beforeVadStop' in value && typeof value.beforeVadStop !== 'boolean') return null;
    if ('vadToPlaybackMs' in value && (value.beforeVadStop || !duration(value.vadToPlaybackMs))) return null;
    if ('holdMs' in value && (!value.buffered || !duration(value.holdMs) || value.holdMs > 2200)) return null;
    if ('gateToSignalMs' in value && !duration(value.gateToSignalMs)) return null;
    for (const key of ['packetsReceived', 'packetsLost', 'concealedSamples']) {
      if (key in value && (!count(value[key]) || !duration(value.openMs))) return null;
    }
    if ('maxJitterMs' in value && (!duration(value.maxJitterMs) || !duration(value.openMs))) return null;
    if ('openMs' in value || 'endReason' in value || 'signalSpanMs' in value) {
      if (!duration(value.openMs) || !PLAYBACK_ENDS.includes(value.endReason as PlaybackEnd)) return null;
      if (duration(value.gateToSignalMs) && value.gateToSignalMs > value.openMs) return null;
      if ('signalSpanMs' in value && (!duration(value.signalSpanMs) || !duration(value.gateToSignalMs)
        || value.signalSpanMs > value.openMs - value.gateToSignalMs)) return null;
    }
    return value as PlaybackReport;
  }
  if (!OPERATIONS.includes(value.operation as Operation)) return null;
  if ('firstOutputMs' in value && (!duration(value.firstOutputMs) || value.firstOutputMs > value.durationMs)) return null;
  if ('usage' in value && (!object(value.usage) || Object.keys(value.usage).length === 0
    || !Object.entries(value.usage).every(([key, val]) => TOKEN_FIELDS.includes(key as typeof TOKEN_FIELDS[number]) && count(val)))) return null;
  return value as ResponseReport;
}
