# Local voice integration and evidence limits

## Mobile tutor calls · 2026-12-13

The [mobile call measurements](evidence/2026-12-13-mobile-tutor.md) cover
the current changes. The earlier review below records the starting point.

Pressing the enabled call button starts two read-only requests for the
session revision and voice readiness. A click consumes those checks once
within 750 ms. Cancelling the gesture aborts both requests.
Keyboard activation and long presses perform fresh checks.
Only a confirmed start can retry a release, allocate a segment or ask for
microphone access. After the checks pass, permission and offer preparation overlap the
authenticated segment allocation. The browser sends no SDP until the
matching segment arrives. A cancelled start stops tracks, including tracks
that arrive late, and reconciles a late segment while the session is current.
The browser bounds the allocation request and never retries a lost reply.
Page hide cancels pending startup. Opening a lesson never warms up the mic.
At hangup the client reports call time while reading the current revision.
It waits for both operations and rechecks ownership before stopping the segment.

### GPT-Live 1.1 conversation and oral assessment

The broker exchanges SDP with [Live WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live)
through `POST /v1/live/sessions`. It selects `gpt-live-1.1`, Calandria,
client delegation and `store: false`. The app uses one microphone and one
WebRTC connection. It requests mono input, echo cancellation, noise suppression
and automatic gain control. Browser support determines the effective settings.
The connection is ready after `session.started`. The browser still uses the
`openai-realtime` adapter identifier to preserve existing lesson integrations.

Before translation acceptance and throughout verb practice, Live can
deliver a reviewed hint or a repeat. A quiet context update carries the
current hint. An instruction supplies a specific validated line.
Only matching output transcript fragments can open this player. If a repeat
and a hint share an opening, the player waits for a distinguishing word. A diverging
fragment closes it. An append acknowledgment never proves delivery.
The player follows remote audio energy and transcript activity through the
end of speech. During a response, two fresh high microphone samples less
than 180 ms apart can interrupt before server VAD. Sampling speeds up
after a loud reading and stops between lines. Both VAD and the **Interrupt**
control mute locally and stop the current line. Track muting happens before
the microphone reaches Live. Transcript timing is approximate and can lag
playback. This is a streaming guard and cannot guarantee word-perfect audio.

After translation acceptance, oral questions and explanations enable
[direct Live discussion](https://developers.openai.com/api/docs/guides/live-prompting).
The app supplies the authored Spanish sentence and the current mode.
While the assessor works, Live can respond to the learner's speech.
The app requires an input fragment on the armed turn, increasing output
timestamps and bounded coaching text. It screens incoming fragments for
unsafe markup and premature judgments. It never uses this text to grade.
Streaming checks cannot prove semantic accuracy or withhold words already
played. Typed questions and explicit hints keep their existing validation.

When Live starts before the end of the learner's turn, the app checks
microphone activity where supported. If still loud, a running Web Audio
player can [hold the remote track](https://developers.openai.com/api/docs/guides/voice-server-controls?api=live#check-speech-before-playback)
for 600 ms. The gate can open on confirmed speech stop or 80 ms of quiet.
If the gate misses its 550 ms deadline, the app discards the line and
uses the graded response. New speech, cancellation and navigation
disconnect the buffered audio. The HTML speaker stays muted during this
path. Browsers supporting a jitter buffer target receive a 30 ms preference.

The assessor receives the prior line as it stood at the start of the
utterance. A concurrent coaching response cannot enter its own grading
context. The accepted translation comes from the matching acoustic
result when available, independent of caption timing. Only an exact
match to the normalized accepted wording supplies
reference tenses. The grader still evaluates unlisted translations.
Before releasing positive compact explanation evidence, the broker checks
the assessor's account against a separate transcription of the same item.
If the verdict arrives first, the broker allows up to 650 ms for that
observation within the existing request deadline. Missing confirmation,
conflicting explicit tense claims and clear questions can withhold credit.
A bare tense label cannot establish structure or contextual meaning.
This check uses a bounded classification of the independent caption.
It cannot grant credit, infer pronunciation or create a negative mark.
It adds no request and runs independently of the discussion player.
Each turn has one delivery record so a late verdict can settle the grade
without repeating speech or undoing an interruption. If the verdict
finishes the exercise, an active reply can finish in the same exercise
without publishing previous-stage captions into the completion screen.

The [fixed speech player](https://developers.openai.com/api/docs/guides/live-conversations#greet-before-the-caller-speaks)
uses application-authored Calandria lines. Nine prompts cover two invitations
to explain, three reviewed hints, explanation completion, two verb prompts
and a request for clarification. Another 24 teaching points cover English
tense formation, time references, auxiliaries and subject agreement. Only
a validated line with an exact text and voice match can take this path.
The player requests same-origin AAC files as needed with SHA-256 integrity
checks and ordinary HTTP caching. The call
can reuse its decoded buffer. Data Saver skips new loads when reported.
The 280 ms deadline for directed lines includes download, decoding and audio readiness.
Missing or blocked audio and slower repeats use Live. A cancelled line
cannot start later or trigger a second fallback.

On an unambiguously matched English translation, the discussion player
may use up to 420 characters of input fragments from the current turn to
choose a teaching point. The candidate can change as the learner continues.
The phone prepares that asset and samples level on the existing microphone
with Web Audio. After detecting speech it needs 360 ms of fresh quiet
samples or the assessor's speech stop before playing. This meter has no
speaker output. Cancellation disconnects it and aborts pending requests.
If the topic is unclear, the learner self-corrects or the selected audio
is unavailable, ordinary Live discussion remains available. The fragments
are discarded with the turn and cannot contribute to assessment.

WebRTC output stays muted during local playback. The microphone remains
available for interruption unless the learner muted it. Outside discussion,
a quiet update informs Live of the line for repeat requests. Interrupt,
stage changes, hangup and voice detection cancel the owned source.
Hangup clears the decoded buffers and closes the audio context.

Following the [OpenAI audio-dependent migration guidance](https://developers.openai.com/api/docs/guides/live-migration#preserve-decisions-that-depend-on-audio),
a server [sideband](https://developers.openai.com/api/docs/guides/voice-server-controls?api=live#receive-reflected-audio)
relays the same incoming PCM16 audio at 24 kHz to an independent
`gpt-realtime-2.1` assessor. Automatic responses are off. Server VAD keeps
300 ms of leading audio and waits for 380 ms of silence. The assessor
commits audio before transcription finishes. Its structured response can
run in parallel with ASR. A late transcript fills the display once and
cannot create a second attempt. Only the original audio item may supply
oral evidence. Neither Live transcript stream can award credit.

The browser posts its lease token to `/api/realtime/session/events` for a
bounded NDJSON stream. Reverse proxies must forward chunks without buffering.
`/api/realtime/session/assessment` takes the same token and one constrained
result request or cancellation. The server verifies ownership and active
lease, checks the tool, limits inputs and reserves each audio item once.
The browser queues up to 64 early assessment events (64 KiB of text)
while the independent Live handshake finishes. It drains them after the
ready notification and drops them on a context change, failure or disconnect.
The assessor cannot play audio into the phone. The Live sideband and assessor
close with the lease. No microphone audio is recorded by the application.

For a translation or committed verb attempt with open pronunciation targets,
the phone sends a compact `lesson.assess` message with the exercise mode,
curriculum ID, captured item, request ID and requested obligations. The
broker resolves the authoritative lesson and builds the forced function.
The grader selects a reviewed hint topic for translations and can group
verb targets that share a verdict and clarity decision. Duplicate, unknown
or overlapping targets invalidate a group result. A question only supplies
coaching and cannot award credit.

For other turns the phone sends `lesson.request` with the lesson, stage,
request kind and only the applicable inputs. The server resolves the
curriculum, including the selected photo, and builds the instructions
and forced tool. It rejects raw provider commands and extra fields.
When the accepted translation is available, a spoken explanation uses
the sentence's own rubric. The assessor listens for tense, construction
and contextual meaning independently. It can group matching judgments,
and omitted parts remain uncertain. Other detailed turns retain the
original prompt and bounded result schema. The size of an HTTP request
does not measure microphone traffic, model tokens or billing.

A verdict needs actual captured audio, positive input
audio token usage on the matching response, and an explicit clarity decision.
Token counts alone cannot establish pronunciation or linguistic accuracy.
Unattempted obligations may be returned by name. Questions and commands
without attempted work may omit the entire list by returning an empty array.
Both shortcuts only produce uncertainty, never acceptance or rejection.
The last approved line that started playback is available to the next turn
in the same stage for repetition. It is cleared on stage or exercise change
and never persisted by the browser.

Sentence practice reserves up to three waiting turns while an earlier
verdict is pending, keeping the latest corrections if the queue fills.
Each turn can address only remaining obligations in its original stage.
An older transcript arriving after a newer final cannot replace that turn.

## Tutor call review · 2026-12-13

The [local verification notes](evidence/2026-12-13-tutor-calls.md) distinguish
live synthetic speech input from simulated playback and lifecycle checks.
The original implementation history below predates this review.

The authenticated start checks readiness once and waits for earlier local
hangups before requesting a call segment. A failed release allows an explicit
retry and does not prevent a written exit. The adapter keeps event IDs unique
across connections and retains the accepted spoken translation in memory for
the current exercise. Revising it or replacing the exercise discards that text.

The start of a new utterance interrupts playback. A late assessment can still
update valid obligations but cannot speak over that utterance. An interrupted
answer releases its question hold, including when synthesis has completed and
audio is still playing. Sentence stage changes use short local instructions
for the new stage, with the same speech validation as other coaching.

EN-WP-01 owns this recovery implementation of EN-WP-04 after the separately
dispatched environment failed provisioning. No other task writes `src/voice`,
`src/assessment`, `server`, root composition or shared contracts in this checkout.
The feature owners retain `src/features/verbs` and `src/features/sentences`.

## Stable composition

EN-WP-08 extends provider task data and instructions to eight present/past tenses,
including questions/negatives, regular/irregular auxiliary rules, temporal context
and actual accepted-translation explanation. Both verb modes receive contextual
past examples. Progressive base-family evidence cannot certify the separate
lexical participle. These are prompt/contract integration changes, not a claim
that a real model has evaluated the new curriculum. Existing audio provenance,
stale-stage/attempt guards and no-spoiler envelopes remain required.

`createMockVoiceAdapter()` and `createRealtimeVoiceAdapter()` implement
`VoiceAdapter`. Root `LessonSession` supplies a memory-only `sessionId`, adapter,
settings and completion callback through `LessonModuleProps`. It owns explicit
phone-button startup, mute, pause/resume, lesson replacement and unmount cleanup.
The application composes only the live adapter; test adapters stay in fixtures.
Preference changes preserve the mounted session. Opening preferences emits a
scoped `presentation-hold`; helper holds stay independent. The optional
`askQuestion({ ...identity, requestId, text })` treats typed questions as
conversation, never pronunciation evidence. `response-pending` holds the
controller while generation is running; playback completion is a separate event.

Feature audio subscribers allocate current attempts and call `voice.submit`,
or reserve queued audio synchronously with the stable root `claimUtterance(id)`
callback. Both paths mark the same bounded set of handled utterance IDs without
creating an extra provider call. All three routes receive this callback. The root
forwards an unclaimed final live utterance as conversation-only input, so questions
remain possible after all obligations are accepted. That path creates no learning
acceptance. Stop/restart invalidates any queued fallback microtask. Microphone
speech interrupts playback immediately; pause/stop/question intent is interpreted
after the correlated model response. The visible pause control disconnects immediately.
`Resume call` reconnects the same lesson and releases pause/question intent. Preferences and
helper changes must never reconnect the adapter.

Speech end does not mean transcription end. A dedicated `transcription-pending`
count holds the completion gate until each final transcript has been delivered,
including out-of-order turns. A 20-second timeout after speech ends produces a
transport error, preserving the exercise; it never releases a completed verb into
automatic advancement. Exercise replacement/disconnect cancels pending work.
Same-exercise sentence stage changes preserve outstanding audio/transcription.
Each sentence transcript carries an adapter-owned `sentenceScope` capture receipt.
The stage is fixed at speech start; any intervening stage transition invalidates
assessment eligibility, including translation/explanation/translation cycles.
Missing or stale receipts create no sentence attempts. The root may still forward
that turn as conversation with zero evidence refs, and the learner is asked for a
fresh response. The protocol independently checks its recorded capture before
accepting assessment refs, so caller-supplied current refs cannot promote old audio.
Duplicate speech-start events preserve the first capture. Mock mode enforces the
same stage boundary; no extra persistence or provider request is introduced.
If a queued verb turn loses all assessment targets because the preceding turn
finished them, it is forwarded as conversation with no evidence refs. Unclear
queued turns ask for clarification and keep progression blocked.

## Test and real evidence boundaries

Mock adapters are internal test fixtures, not an application mode. `simulateUtterance(text, outcome)` registers an explicit
fixture; the outcome is accepted, incorrect or uncertain. It uses no microphone,
network or semantic/acoustic model. Unknown utterances cannot silently pass.
Typed spelling uses local grapheme comparison in both adapters; missing characters
are marked as gaps without supplying the answer. Oral success always needs actual
audio in the real protocol or explicitly permitted mock evidence in the controller.

The real adapter uses native WebRTC plus a same-origin SDP broker. The permanent
key stays in the server process. Provider JSON is validated, correlated by request
metadata, and mapped to independently versioned attempts. Real pronunciation
requires a captured audio item and the provider's `audioClear` flag. Transcription
is an ancillary signal. A model can still misjudge pronunciation, grammar, intent
or whether a sentence is original: those judgments need real evaluation.

Assessment, hint and question responses force the `report_lesson_result` function
with a bounded JSON Schema. A prompt asking for JSON alone is insufficient:
Realtime can return ordinary prose, including a text preamble alongside a forced
function. The protocol ignores assistant text preambles and validates the single
expected function's arguments. Other functions, duplicate calls, malformed
arguments and mismatched request identifiers fail closed. Existing attempt,
audio and coaching checks still apply. The function only carries a result; it
executes no external action and does not trigger a tool continuation. Live voices the validated line independently.

Hints are requested per level and stage. Before sentence translation acceptance,
text and speech use the same strict reviewed prompt envelope in
`src/assessment/coaching-policy.ts`. Rejected wording never reaches playback.
For a validated oral assessment with an empty or unsuitable coaching line,
the app can select a local stage cue and check it before speaking.
The sentence feature uses the same decisions for
display and explicitly labels authored fallbacks from fixture/legacy adapters.
This limits free-form model coaching before acceptance; it does not establish
general semantic safety. Other stages retain conservative lexical checks. Only
validated coaching text is scheduled for speech. The streaming checks above
limit drift during Live playback. Sentence explanation receives the
accepted learner translation in memory and retains valid alternative constructions.

## Local setup and limits

`npm run dev` (or `node scripts/dev-local.mjs`) starts the frontend and broker
together. The broker loads the optional `accounts.local/app.env` and then
`.env.local` through Node's env-file loader; inherited variables take precedence.
The launcher honors saved `ALLOW_PAID_VOICE`, with `--voice` / `--no-voice`
overrides for one run. The credential example enables availability after a key is
configured. Opening a lesson only checks availability. The phone button requests
microphone permission and starts the call after the learner explicitly selects it.
Ctrl-C stops both processes, and occupied ports are preserved. See the README's
[credential setup](../README.md#credentials-and-live-voice).

`npm run dev:voice` also binds `127.0.0.1:8787` and loads the same optional env files.
Without both server-only
`OPENAI_API_KEY` and `ALLOW_PAID_VOICE=1`, session creation returns 503 and makes
no provider call. The normal dev/preview servers proxy `/api/realtime` locally.
Use an ignored env file and explicit paid-call scope; do not commit an env file
or put credentials in `VITE_*`. `OPENAI_LIVE_MODEL` selects the conversational model.
`OPENAI_REALTIME_MODEL` selects the acoustic assessor. Both sessions and
transcription can contribute to cost. Set account limits accordingly.

The broker rejects non-loopback hosts, unapproved origins, non-JSON and oversized
offers. It has one in-process pending/session lease for at most ten minutes, no
automatic paid retries, no request-body logging and no upstream error-body relay.
The browser independently stops tracks, fetches, channels, playback and timers.
Abort after a permission prompt also stops a late-arriving stream. Restarting the
broker resets its lease; this is a local development guard, not authentication,
a dollar budget, account rate limit or production security boundary. A successful
SDP exchange reserves the lease even if its response is invalid. A valid exchange
also returns an opaque, memory-only release token. Pause, route replacement and
page exit close local media immediately and request same-origin session teardown.
The broker validates that token against the active lease, then calls the provider
hangup endpoint using its server-owned call receipt. A successful hangup clears
the lease. When the browser peer closes first, the broker also treats an exact
HTTP 404 with `error.code` equal to `session_id_not_found` for its current in-memory
receipt as absent. This is a local recovery decision, with no billing inference.
Generic 404s, restored receipts with a missing call, and ambiguous responses
remain unresolved. Concurrent closes share one request per token. A late owned
release cannot replace or terminate the newer lease. Failures require an
explicit retry. The broker keeps the permanent credential and durable receipt server-side.
The Live data channel contains a transient provider session ID. A disconnected browser during setup triggers orphan cleanup when the
bounded upstream exchange returns a call receipt. Page-exit teardown remains
best effort; crashes and unavailable network/provider still need the lease limit.

Only whitelisted learner preferences persist locally. Audio, transcript, rubric
results, tokens and provider choice stay out of storage. Audio reaches the
provider during live sessions; provider retention, account controls, exact costs,
physical mobile support and acoustic/latency quality have not been verified.
No public deployment, auth system, analytics, CI or database is installed here.

## Startup failure diagnostics

The authenticated readiness endpoint checks configuration presence. A ready
response does not prove that the provider will accept a call, that credits or
spending allowance remain, or that a microphone can connect.

Local broker authentication and provider authentication are separate. A rejected
provider request remains broker HTTP 502. Its optional `failure` envelope contains
only a validated category and numeric upstream status; the browser chooses a
static message. Provider messages, response bodies, arbitrary codes and request
identifiers are never displayed or exported. Unknown or mismatched diagnostics
retain the generic startup error.

Known provider credit, spending, quota, rate, access, configuration and model
failures follow the [official API error codes](https://developers.openai.com/api/docs/guides/error-codes#api-errors).
Only a 429 or 404 diagnostic body is inspected, with a 4 KiB byte limit and a
one-second deadline. Rejected canonical reservations and local leases are
released before diagnostic parsing. A failed diagnostic stream cannot keep a
rejected call reserved. Upstream network failures still retain their existing
conservative ambiguous-call behavior.

When Phoenix is configured, the server-observed creation span records upstream
HTTP status and the allowlisted failure category. Configuring diagnostics does
not enable telemetry, transcript capture, calls or automatic retries. A startup
failure never creates learner assessment evidence.

## Validation categories

Unit tests use deterministic fixtures and a fake clock. Protocol tests inject
provider JSON and audio-item references. Lifecycle tests inject fake media tracks,
peer connections and broker fetches. Broker tests run a loopback HTTP server with
an injected upstream fetch and a fake key. Browser checks use actual Chromium
rendering with injected media/peer objects and intercepted broker responses, with
no physical microphone access or provider calls.
None of these categories is real-voice evidence.

Protocol design references (checked 2026-10-16):
[official WebRTC guide](https://developers.openai.com/api/docs/guides/realtime-webrtc)
and [official conversation guide](https://developers.openai.com/api/docs/guides/realtime-conversations).
The teardown implementation uses the [official hangup endpoint](https://developers.openai.com/api/reference/resources/realtime/subresources/calls/methods/hangup)
(checked 2026-10-17); injected transport checks do not establish real provider behavior.
