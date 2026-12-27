import assert from 'node:assert/strict';
import test from 'node:test';
import { SpanStatusCode } from '@opentelemetry/api';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace-base';
import { PhoenixTelemetry } from '../server/telemetry';
import { LIVE_MODEL } from '../src/foundation/live-model';
import { parseTelemetryReport, type ConnectionReport, type PlaybackReport } from '../src/voice/telemetry-schema';

const collector = { endpoint: 'http://127.0.0.1:6006/v1/traces', project: 'fixture' };
const connection: ConnectionReport = { kind: 'connection', sequence: 1, durationMs: 584.5, outcome: 'completed',
  modelVerified: true, bufferAvailable: false };
const preview: PlaybackReport = { kind: 'turn', sequence: 2, durationMs: 727, outcome: 'completed',
  path: 'preview', buffered: true, holdMs: 82, vadToPlaybackMs: 125 };
const early: PlaybackReport = { kind: 'turn', sequence: 3, durationMs: 455, outcome: 'completed',
  path: 'discussion', buffered: false, beforeVadStop: true, gateToSignalMs: 135.5,
  openMs: 1535.5, signalSpanMs: 1400, endReason: 'new-input',
  packetsReceived: 72, packetsLost: 1, concealedSamples: 960, maxJitterMs: 23.5 };

test('the tutor relay accepts bounded timings and rejects content, mixed schemas and contradictory playback times', () => {
  for (const valid of [connection, preview, early, { ...early, path: 'hint' },
    { ...early, path: 'directed', beforeVadStop: false, vadToPlaybackMs: 0 }]) {
    assert.deepEqual(parseTelemetryReport(valid), valid);
  }
  for (const invalid of [
    { ...connection, model: 'PRIVATE' }, { ...connection, modelVerified: 'true' }, { ...connection, bufferAvailable: 0 },
    { ...connection, sequence: 1.5 }, { ...connection, durationMs: NaN }, { ...connection, path: 'hint' },
    { ...early, outcome: 'unknown' }, { ...early, path: 'PRIVATE' }, { ...early, transcript: 'PRIVATE' },
    { ...early, buffered: null }, { ...early, beforeVadStop: 0 }, { ...early, vadToPlaybackMs: 1 },
    { ...early, holdMs: 10 }, { ...early, usage: { totalTokens: 1 } }, { ...early, sequence: 513 },
    { ...early, gateToSignalMs: -1 }, { ...early, gateToSignalMs: 'PRIVATE' }, { ...early, gateToSignalMs: NaN },
    { ...early, openMs: 100 }, { ...early, endReason: 'PRIVATE' }, { ...early, signalSpanMs: 1401 },
    { ...early, openMs: NaN }, { ...early, signalSpanMs: -1 }, { ...early, signalSpanMs: 'PRIVATE' },
    { ...early, packetsReceived: 'PRIVATE' }, { ...early, packetsLost: -1 }, { ...early, concealedSamples: 12.5 },
    { ...early, maxJitterMs: Infinity }, { ...early, concealedSamples: 100_000_001 }, { ...early, ssrc: 123 },
    { ...preview, packetsLost: 0 }, { ...preview, maxJitterMs: 1 },
    { ...preview, openMs: 500 }, { ...preview, endReason: 'quiet' }, { ...preview, signalSpanMs: 500 },
    { ...preview, openMs: 500, endReason: 'content', signalSpanMs: 0 },
    { ...preview, durationMs: 600_001 }, { ...preview, holdMs: -1 }, { ...preview, holdMs: 2201 },
    { ...preview, vadToPlaybackMs: Infinity }, { ...preview, vadToPlaybackMs: -1 }, { ...preview, vadToPlaybackMs: '1' },
  ]) assert.equal(parseTelemetryReport(invalid), null);
});

test('one synthetic session attributes the evaluator and voice separately and records early playback without invented latency', async t => {
  const exporter = new InMemorySpanExporter();
  const telemetry = new PhoenixTelemetry(collector, exporter);
  t.after(() => telemetry.shutdown());
  const assessmentModel = 'gpt-realtime-fixture';
  const session = telemetry.open(LIVE_MODEL, 600, true, assessmentModel)!;
  session.setup('completed', 200);
  for (const report of [connection, preview, early]) assert.equal(telemetry.accept(session.receipt, report), 'accepted');
  assert.equal(telemetry.accept(session.receipt, { ...early, sequence: 1 }), 'duplicate');
  assert.equal(telemetry.accept(session.receipt, { ...early, sequence: 4, audio: 'PRIVATE' }), 'invalid');
  let sequence = 3;
  for (const operation of ['assessment', 'question', 'hint', 'transcription', 'speak']) {
    assert.equal(telemetry.accept(session.receipt, { kind: 'response', sequence: ++sequence, operation, outcome: 'completed',
      durationMs: 120 }), 'accepted');
  }
  session.end('completed');
  assert.equal(telemetry.accept(session.receipt, preview), 'expired');
  await telemetry.flush();
  const spans = exporter.getFinishedSpans();
  const named = (name: string) => spans.find(span => span.name === `realtime.${name}`)!;
  const root = named('session');
  for (const span of [root, named('session.create')]) {
    assert.equal(span.attributes['app.voice.model'], LIVE_MODEL);
    assert.equal(span.attributes['app.assessment.model'], assessmentModel);
  }
  const playback = spans.filter(span => span.name === 'realtime.playback');
  assert.equal(playback.length, 2);
  for (const span of [...playback, named('connection')]) {
    assert.equal(span.parentSpanContext?.spanId, root.spanContext().spanId);
    assert.equal(span.spanContext().traceId, root.spanContext().traceId);
    assert.equal(span.attributes['app.evidence.source'], 'browser-reported');
    assert.equal(span.attributes['app.telemetry.synthetic'], true);
    assert.equal(span.attributes['openinference.span.kind'], 'CHAIN');
    assert.equal(span.attributes['app.voice.model'], LIVE_MODEL);
    assert.ok(!Object.keys(span.attributes).some(key => key.startsWith('llm.')));
  }
  assert.equal(named('connection').attributes['app.connection.model_verified'], true);
  assert.equal(named('connection').attributes['app.connection.buffer_available'], false);
  assert.equal(named('connection').attributes['app.connection.duration_ms'], 584.5);
  const buffered = playback.find(span => span.attributes['app.playback.path'] === 'preview')!;
  assert.equal(buffered.attributes['app.playback.hold_ms'], 82);
  assert.equal(buffered.attributes['app.playback.vad_to_playback_ms'], 125);
  const discussion = playback.find(span => span.attributes['app.playback.path'] === 'discussion')!;
  assert.equal(discussion.attributes['app.playback.before_vad_stop'], true);
  assert.equal(discussion.attributes['app.playback.gate_to_signal_ms'], 135.5);
  assert.equal(discussion.attributes['app.playback.open_ms'], 1535.5);
  assert.equal(discussion.attributes['app.playback.signal_span_ms'], 1400);
  assert.equal(discussion.attributes['app.playback.end_reason'], 'new-input');
  assert.equal(discussion.attributes['app.playback.packets_received'], 72);
  assert.equal(discussion.attributes['app.playback.packets_lost'], 1);
  assert.equal(discussion.attributes['app.playback.concealed_samples'], 960);
  assert.equal(discussion.attributes['app.playback.max_jitter_ms'], 23.5);
  assert.equal(discussion.attributes['app.playback.vad_to_playback_ms'], undefined);
  for (const kind of ['assessment', 'question', 'hint']) assert.equal(named(kind).attributes['llm.model_name'], assessmentModel);
  assert.equal(named('transcription').attributes['llm.model_name'], 'gpt-4o-mini-transcribe');
  assert.equal(named('speak').attributes['llm.model_name'], LIVE_MODEL);
  assert.doesNotMatch(JSON.stringify(spans.map(span => span.attributes)), new RegExp(`PRIVATE|${session.receipt}`));
});

test('the server traces lifecycle failures before a provider receipt exists and skips successful readiness polls', async t => {
  const exporter = new InMemorySpanExporter();
  const telemetry = new PhoenixTelemetry(collector, exporter);
  t.after(() => telemetry.shutdown());
  telemetry.lifecycle('status', 200, 3);
  telemetry.lifecycle('status', 503, 5);
  telemetry.lifecycle('start', 409, 7.5);
  telemetry.lifecycle('reconcile', 200, 11);
  telemetry.lifecycle('stop', 200, 10);
  telemetry.lifecycle('end', 502, 32);
  telemetry.lifecycle('PRIVATE' as 'start', 200, 10);
  telemetry.lifecycle('start', 600, 10);
  telemetry.lifecycle('start', 200, Infinity);
  telemetry.lifecycle('start', 200, -1);
  await telemetry.flush();
  const spans = exporter.getFinishedSpans();
  assert.deepEqual(spans.map(span => span.name).sort(), ['end', 'reconcile', 'start', 'status', 'stop'].map(op => `realtime.lifecycle.${op}`));
  for (const span of spans) {
    assert.equal(span.parentSpanContext, undefined);
    assert.equal(span.attributes['app.evidence.source'], 'server-observed');
    assert.equal(span.attributes['app.telemetry.content_capture'], false);
    assert.equal(span.attributes['app.telemetry.audio_capture'], false);
    assert.equal(span.attributes['session.id'], undefined);
    assert.equal(span.status.code, span.attributes['http.response.status_code'] === 200 ? SpanStatusCode.OK : SpanStatusCode.ERROR);
  }
  const start = spans.find(span => span.name === 'realtime.lifecycle.start')!;
  assert.equal(start.attributes['app.lifecycle.duration_ms'], 7.5);
  assert.equal(start.attributes['http.response.status_code'], 409);
  assert.equal(start.attributes['app.outcome'], 'failed');
});
