# Phoenix model-call observability

The optional server exporter sends content-free OpenInference spans over OTLP
HTTP/protobuf. Each `realtime.session` uses a fresh random session identifier.
The voice spans omit learner identifiers. The broker also traces account
operations that can fail before the browser obtains a provider session.

## Configure the server

Tracing is disabled without an explicit collector endpoint. Set server process
variables, or add them to your existing ignored env file while preserving other
configuration. Never use `VITE_*` for telemetry configuration or credentials.

```sh
OTEL_EXPORTER_OTLP_ENDPOINT=https://collector.example \
PHOENIX_PROJECT_NAME=lang-lessons npm run dev:voice
```

For an ignored env file, Node can load it explicitly.

```sh
node --env-file=.env.local --import tsx server/index.ts
```

This command starts only the local broker. It does not enable paid voice unless
`ALLOW_PAID_VOICE=1` and the existing provider key are separately configured.
Starting the broker or exporting traces does not itself call a model.

| Variable | Meaning |
| --- | --- |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | Exact trace ingestion URL; highest priority |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OTLP gateway base URL; `/v1/traces` is appended |
| `PHOENIX_COLLECTOR_ENDPOINT` | Direct Phoenix base URL or `/v1/traces`; used when no OTLP gateway override exists |
| `PHOENIX_PROJECT_NAME` | Phoenix project; defaults to `lang-lessons` |
| `PHOENIX_API_KEY` | Optional Phoenix bearer credential, used only when the selected collector requires it |
| `OTEL_SDK_DISABLED=true` | Disable tracing even when an endpoint is configured |
| `PHOENIX_CAPTURE_TRANSCRIPTS` | Separate debug capture switch. Leave false for content-free call diagnostics |

Use a distinct project such as `lang-lessons-local` for development. Check
the broker startup line for `Phoenix tracing enabled` and `content capture
disabled`. An inherited `OTEL_SDK_DISABLED=true` in a shell or tmux session
takes precedence over the env file. To enable tracing only in this process,
run `env -u OTEL_SDK_DISABLED npm run dev` with the server env file configured.

Use the existing infrastructure's application OTLP gateway when it authenticates
and forwards to Phoenix. Its owning infrastructure repository controls routing,
credentials and retention. Direct Phoenix ingestion may require a Phoenix key;
`OPENAI_API_KEY` is never used for trace export. Endpoint URLs must use HTTPS,
or HTTP on loopback for local testing, without URL credentials, query or fragment.
The exporter uses the system certificate trust store. There is no TLS bypass.

## Investigate a call in Phoenix

Start with the call time in the configured project. Lifecycle spans stand
alone because allocation can fail before a provider receipt exists. Do not
join concurrent calls by time alone.

| Span | What to inspect |
| --- | --- |
| `realtime.lifecycle.start`, `.stop`, `.reconcile`, `.end` | Account allocation, account stop, recovery and broker hangup. Check `http.response.status_code` and `app.lifecycle.duration_ms`. A 409 indicates a state conflict. A local 499 means the response closed before completion and the mutation may have committed. |
| `realtime.lifecycle.status` | Failed readiness requests only. Successful polling is omitted. |
| `realtime.session.create` | Provider setup, upstream HTTP status and allowlisted `app.provider.failure_category` when available. Compare `app.voice.model` with `app.assessment.model`. |
| `realtime.connection` | Browser start through the Live handshake. Check `app.connection.duration_ms`, `app.connection.model_verified` and `app.connection.buffer_available`. This interval overlaps server setup. |
| `realtime.playback` | One span per speaker opening, reported when it closes. `app.playback.path` is `discussion` for direct speech and `directed` for a validated written request. Older clients also reported `preview` and `hint`. `app.playback.hold_ms` measures buffering when observed. |
| `realtime.assessment`, `.question`, `.hint`, `.transcription` | Independent model work. `llm.model_name` identifies the assessor or transcriber. A Live playback event carries no inferred token usage. |

For a correlated learner turn, `app.playback.duration_ms` runs from the
observed speech start to playback authorization. A standalone cue has zero
duration. `app.playback.vad_to_playback_ms` starts at the browser's receipt
of the voice activity detector's speech-stop event. If the gate opened
earlier, look for `app.playback.before_vad_stop=true`. With no correlated
speech neither field is present.

For cut-off speech, inspect `app.playback.end_reason` and `app.playback.open_ms`.
The latter includes quiet time before the app closes the speaker.

| End reason | Local decision |
| --- | --- |
| `quiet` | The inactivity window expired. |
| `speech` | New voice activity coincided with sustained mic energy. |
| `new-input` | Live supplied another learner turn. |
| `content`, `script-mismatch` | The conversation guard rejected a caption or a reading departed from its validated text. |
| `interrupt`, `replaced`, `session` | An explicit stop, exercise change, replacement or session teardown retired the line. |

`app.playback.gate_to_signal_ms` measures time to the first detected signal.
`app.playback.signal_span_ms` runs from the first to the last detection and
can include pauses. The player samples inbound WebRTC energy or the output
of a released Web Audio hold about every 50 ms. Both fields can be absent
when no signal was observed. These measurements cannot establish what came
out of a physical speaker. No audio levels, captions or mic samples are sent.

On browsers with inbound audio statistics, compare `app.playback.packets_received`,
`packets_lost`, `concealed_samples` and `max_jitter_ms` under that same prefix.
The first three are counter changes between samples while the speaker is
open, including quiet time. A reset starts a new baseline. A missing field
means there were insufficient observations. Concealed samples are a count of
samples synthesized by the receiver. A loss or jitter spike can help explain
a broken-up reply but cannot establish what the listener heard. No additional
polls, raw WebRTC reports or network identifiers are sent.

A verdict that the provider marked completed but the client could not
validate appears as an incomplete assessment. It leaves the attempt uncertain.
Use the numeric durations for latency analysis. Span placement in the
waterfall is approximate because reports arrive in batches.

See the [French call measurements](evidence/2026-12-27-tutor-phoenix.md)
for an independent browser audio measurement and its limitations.

## Recorded data and trust

Session setup latency and upstream HTTP status are observed by the server.
Responses carry an operation, completion/failure/cancellation/timeout outcome,
duration, first output latency when observed, and reported usage. Token fields
include input, output, total, text, audio, cached input and cached text/audio
breakdowns when present. Missing usage stays unknown; it is never replaced with
zero, derived from text, or converted into an invented monetary charge.

The adapter passes parsed provider events to a separate observer. It extracts
only bounded counters, durations, flags and fixed enums for the same-origin broker.
The broker validates the entire report and correlates it with an opaque receipt
issued for that session. Client reports are marked `app.evidence.source =
browser-reported`; setup spans are `server-observed`. These measurements are
useful for debugging and are not authoritative billing or learning evidence.
No provider sideband connection or additional model request is opened.

Prompts, instructions, learner questions, transcripts, response content, audio,
SDP, provider IDs, exception messages, request headers and credentials are not
exported. There is no global HTTP or provider SDK auto-instrumentation. The server
creates attributes from an explicit allowlist; clients cannot supply arbitrary
attributes, models, timestamps, trace IDs or project names. Learning assessment
and its stale-attempt checks remain independent of telemetry.

## Failure and lifecycle behavior

The browser bounds pending operations to 16, completed operation identities to
512, and queued reports to 64 per session. When the broker advertises batch
support, the browser groups up to eight reports, scheduling a flush after
250 ms or sooner on a full batch or close. The broker validates every entry
before accepting the batch. Older brokers receive individual reports.
Response IDs and transcription items are deduplicated.
Stopping a session finalizes unfinished operations as `incomplete`. A lost
browser leaves a session trace incomplete after the voice cap plus a 20-second
reporting grace period; stale receipts cannot write to a replacement session.
Late usage after cleanup cannot be recovered through this observer.

The server batches at most 128 queued spans, exports batches of 32, and bounds
collector requests to two seconds. Telemetry can be dropped during congestion,
page/process termination or network failure. Export failure cannot fail voice,
reconnect it, retry inference, release the paid-session lease or create learning
acceptance. SIGINT/SIGTERM closes the broker and flushes remaining server spans.
Disable export by removing the endpoint or setting `OTEL_SDK_DISABLED=true`.
There is no infrastructure or retention-setting change in this integration.

## Verification without paid inference

```sh
npm ci
npm run check
node --import tsx --test tests/voice-telemetry.test.ts tests/tutor-traces.test.ts
OTEL_EXPORTER_OTLP_ENDPOINT=https://collector.example npm run telemetry:smoke
```

The smoke exports exactly three synthetic spans in the configured project, with
`app.telemetry.synthetic=true` on every span and fixture token counts. It needs
no OpenAI key, audio, microphone, live session or paid request. Its output reports
collector acceptance separately from Phoenix readback. In Phoenix, select the
configured project and filter on `app.telemetry.synthetic`. Inspect a trace with
one session root, one setup child and one assessment child. Synthetic token
counts must be excluded from real consumption analysis.

Tests cover schema/privacy boundaries, stale receipts, duplicate and mismatched
responses, unknown usage, interrupted requests, exporter failure, a real loopback
OTLP protobuf exporter and the actual adapter with mocked WebRTC. The supplied
Chromium helpers verify actual UI rendering and mock practice separately.
Neither category validates acoustic pronunciation, a physical device, provider
usage completeness, actual charges or Phoenix retention.

Implementation references:
[Phoenix tracing setup](https://arize.com/docs/phoenix/tracing/how-to-tracing/setup-tracing/setup-using-phoenix-otel),
[Phoenix trace ingestion](https://github.com/Arize-ai/phoenix/blob/main/src/phoenix/server/api/routers/v1/traces.py)
and [OpenAI server-side controls](https://developers.openai.com/api/docs/guides/voice-server-controls).
