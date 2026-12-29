# Local voice integration and evidence limits

## Mobile tutor calls

The [requested answer checks](evidence/2026-12-27-requested-answers.md)
measure a reproducible speaker cutoff and a follow-up request with real Live audio.

The [December 27 measurements](evidence/2026-12-27-live-tutor.md) compare
the same synthetic exercise before and during the GPT-Live 1.2 changes.
The [French call trace](evidence/2026-12-27-tutor-phoenix.md) separates
speech detection, assessment, playback authorization and browser audio.
The [December 13 measurements](evidence/2026-12-13-mobile-tutor.md) cover
an earlier version with recorded speech. They do not predict current latency.

Pressing the enabled call button starts two read-only requests for the
session revision and voice readiness. A click consumes those checks once
within 750 ms. Cancelling the gesture aborts both requests.
Keyboard activation and long presses perform fresh checks.
The start click also activates the optional Web Audio context while the
browser still recognizes a user gesture. Cancellation disposes an unused
context. Only a confirmed start can retry a release, allocate a segment or ask for
microphone access. After the checks pass, permission and offer preparation overlap the
authenticated segment allocation. The browser sends no SDP until the
matching segment arrives. A cancelled start stops tracks, including tracks
that arrive late, and reconciles a late segment while the session is current.
The browser bounds the allocation request and never retries a lost reply.
Page hide cancels pending startup. Opening a lesson never warms up the mic.
At hangup the client reports call time while reading the current revision.
It waits for both operations and rechecks ownership before stopping the segment.

### Connection and voice selection

The readiness endpoint advertises support for a
[pre-negotiated data channel](https://developers.openai.com/api/docs/guides/realtime-webrtc-warp#connect-to-gpt-live).
When available, the browser creates a send/receive audio slot and prepares the
offer while awaiting microphone permission. Both sides use channel 4.
The broker accepts only that optional ID and sends it as `transport.dcid`.
The browser attaches the microphone and verifies segment ownership before
sending the offer. Older servers and peers can use in-band negotiation.
This uses one WebRTC optimization and needs no browser flags or extra session.

The broker exchanges SDP with [Live WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live)
through `POST /v1/live/sessions`. It selects `gpt-live-1.2`,
[high speech eagerness](https://developers.openai.com/api/docs/guides/live-conversations#choose-when-to-start-a-reply),
client delegation and `store: false`. The broker validates all 38
[Live voices](https://developers.openai.com/api/docs/guides/live-conversations#voice-options)
against the same catalog as the browser. Account preferences store the tutor
voice (Calandria by default), course reader, role voice, reading speed and an
optional switch to use the tutor voice everywhere. Switching back restores
the separate choices. Clients without these fields retain existing server
values. Changing a setting never starts audio or restarts a call.
The app uses one microphone and one
WebRTC connection. It requests mono input, echo cancellation, noise suppression
and automatic gain control. Browser support determines the effective settings.
The connection is ready after `session.started` confirms a valid Live session ID
and exactly `gpt-live-1.2`. An unsupported provider or model fails startup. The browser still uses the
`openai-realtime` adapter identifier to preserve existing lesson integrations.

### GPT-Live 1.2 conversation and oral assessment

The same [Live discussion](https://developers.openai.com/api/docs/guides/live-prompting)
runs from the first spoken turn through translation, explanation and both
verb modes. Live starts quietly. The browser includes a curriculum selector
with its SDP offer. The server verifies the language and reconstructs just
the displayed verb, reviewed description for the selected photo or Spanish
sentence and stage. It never copies client instructions into the prompt.
Later exercise changes use a silent context update. Accepted wording can
accompany the explanation stage as bounded, untrusted data.

The first substantive Live input caption arms a reply. The first permitted
output fragment can open the speaker even before the independent assessor
detects speech or finishes grading. The call indicator follows microphone
activity and playback. A pending grade or transcription leaves the microphone
available. Oral assessments never request a line, dictate a fallback or
replay an interrupted answer. The server-side assessment path remains the
only source of oral credit. A malformed result settles that attempt as
uncertain without disconnecting the caller. A transport failure still
releases the microphone and ends the session.

Live captions use increasing media timestamps for each speaker. The last
words of a question can arrive during an answer. The player keeps the first
600 ms of overlap together and also accepts adjacent words up to 600 ms
apart until another speech onset. Punctuation alone cannot start a second
reply. The app checks cumulative output for markup,
premature grading claims, unattempted forms and translation spoilers.
A learner can discuss a verb form already tried in this exercise. An explicit
request for the answer, a specific form or a translation allows that reply
to include the solution. The app checks the learner's current words, including
split captions. A new turn resets this permission. Hint requests and requests
to withhold the answer keep the usual checks. These lexical rules cannot
interpret every phrasing or retract samples that have played. Neither asking
for an answer nor hearing it grants credit. Captions cannot certify pronunciation.

Live hears interruptions directly. A fresh input caption outside the
overlap window can close the previous reply. A brief acknowledgment such as
“ajá” during playback leaves the speaker open. Further words, sustained
speech and the interruption button still work. To yield before captions
arrive, the app needs both a new voice activity detector (VAD) onset and
at least five fresh mic readings spanning 320 ms within 550 ms. It rejects
stale samples and decaying peaks. A VAD event or mic noise alone cannot
close a conversation. A manual interruption remains immediate and sends a
stop instruction. Directed readings can also stop on two fresh mic peaks.

Both released audio and new captions renew the reply. After 900 ms of
inactivity the indicator can return to listening. The speaker stays
authorized through pauses up to 2.6 seconds in the same reply. Both
intervals account for any held audio. Neither delays a new question.
Sampling stops between lines.

When Live starts before the end of the learner's turn, the app checks
microphone activity where supported. If still loud, a running Web Audio
player can [hold the remote track](https://developers.openai.com/api/docs/guides/voice-server-controls?api=live#check-speech-before-playback)
for up to 600 ms. The gate can open on confirmed speech stop or 80 ms of quiet.
At release, the delay follows elapsed time plus 35 ms of headroom.
If the gate misses its 550 ms deadline, the app discards the line. New speech, cancellation and navigation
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
When an assessment advances the same sentence, an active reply can finish
without publishing previous-stage captions into the new stage.

For an explicit written question or hint, only a validated line can be
requested through `<say>`. A matching prefix opens the player and divergence
closes it. An append acknowledgment alone cannot trigger playback.
Prerecorded lines, browser speech synthesis and alternate speech models are
excluded from tutor calls. See the [Live checks](evidence/2026-12-26-live-1-2.md).

### Reading study material aloud

Outside calls, the speaker button reads visible study text using a matching
installed voice by default. Personal drafts, provider corrections and external
dictionary text stay on the device. Spanish translation prompts stay silent.
Reading observes the holds for calls, microphone checks and Situations audio.
It supplies no assessment evidence.

Choosing a Live voice enables on-demand course reading. A preview uses a
fixed sample in the study language. `POST /api/realtime/read-aloud` accepts
only a line ID, voice and speed. The ID is the SHA-256 digest of normalized
course text and its language. The server resolves it against its own index,
including the photo hints, and rejects unknown IDs and extra properties.
It requires practice access and checks for outstanding calls. This lets
students listen from preferences and the library without starting a lesson.

### French and Brazilian Portuguese conversations

`POST /api/realtime/situation-speech` accepts a session ID, one authored
line ID and an optional voice. The broker verifies student access to the
active conversation session and checks for outstanding calls. Portuguese
line IDs use the `pt-` prefix. The server verifies that the line belongs to
the session language before requesting audio. Brazilian dictation and
device reading use `pt-BR`. If a local Brazilian voice is unavailable,
device reading reports that state and keeps learner text on the device.

### Playback and replay

The two speech routes share a limit of one stream per learner and at most
eight simultaneous lines per process. Each authorized generation
starts a [Live WebSocket](https://developers.openai.com/api/docs/guides/voice-websockets?api=live)
with the selected voice and 40 ms frames of silence. No microphone, assessment,
learner reply, credentials or draft accompanies the script.

The server checks the model, audio format and voice before accepting audio.
It holds the leading samples for a matching caption, streams 24 kHz mono
PCM16 over a private, non-cacheable response and closes after the expected
words and a silent tail. A divergence, cancellation, timeout or transport
failure ends playback without retry. A later caption cannot recall already
played samples. Brazilian captions can split numeric times and prices across
events. When a fragment could still match the authored words, the server holds
up to one second of subsequent audio for confirmation. A different amount or
time fails the stream. The limit is 20 seconds of audio, or 32 seconds for readings
over 150 characters. The server deadline allows two additional seconds.
The browser resumes Web Audio while connecting and schedules the first
verified block with a 60 ms lead. Only the last fully played clip per player
can be repeated immediately with the same script, session, voice and speed.
The player drops it when the page is hidden or the player is disposed.
The learner can stop preparation or playback and continue by typing.

### Oral assessment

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

For a translation or committed verb attempt with open oral targets,
the phone sends a compact `lesson.assess` message with the exercise mode,
curriculum ID, captured item, request ID and requested obligations. The
broker resolves the authoritative lesson and builds the forced function.
The grader selects a reviewed hint topic for translations and can group
verb targets that share a verdict and clarity decision. Duplicate, unknown
or overlapping targets invalidate a group result. A question without attempted work
cannot award credit. Omitted verb targets stay uncertain, including when
only example sentences remain.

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
audio is still playing. Sentence stage changes update the context silently.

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
acceptance. Stop/restart invalidates any queued fallback microtask. Spoken
interruptions follow the activity and caption checks above. The correlated
model response identifies pause, stop and question intent. The visible
pause control disconnects immediately.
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
executes no external action and does not trigger a tool continuation. Live can respond independently.

Explicit hints are requested per level and stage. Before sentence translation
acceptance, validated written hints and ordinary typed question responses use
the reviewed prompts in `src/assessment/coaching-policy.ts`. For a direct
answer request, the broker and player independently recognize the question
and allow the requested wording without granting credit. Rejected wording
never reaches directed playback. Fixture or legacy fallbacks are labeled
in the sentence feature. Spontaneous speech uses the streaming checks above.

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
or put credentials in `VITE_*`. The spoken model is fixed in
[`live-model.ts`](../src/foundation/live-model.ts). Legacy voice overrides are ignored.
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

A lesson allocation conflict can happen before provider setup. The status
action reads the current lesson and call state. If the start reply was lost
and no live receipt exists, recovery is scoped to the original start operation
and session. It cannot finalize a live call or retire another tab's pending
start. An active or uncertain call requires explicit action. A new start can
retire a prior open segment only with a matching terminal broker receipt
under the session lock. Checking never redials the provider. See the
[Phoenix guide](observability.md) for the corresponding lifecycle spans.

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

See the [Live WebRTC guide](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live)
and the [Live conversations guide](https://developers.openai.com/api/docs/guides/live-conversations).
The broker uses `/v1/live/sessions/{id}/hangup` for current calls. Older
durable receipts retain their original teardown path.
