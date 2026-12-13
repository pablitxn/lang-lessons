# Mobile tutor call validation · 2026-12-13

Local working tree on `codex/lang-lessons-performance`, based on
`f498fe331f29b40c858a5efdf903799970b148c3`. The app and its tests own
these changes. No publication, deployment, account changes or physical
device test took place.

## Personalized discussion in parallel with assessment

The [Live discussion path](../voice-integration.md) responds to oral
explanations and questions once the translation is accepted. The UI can
show the first words before the audio arrives. Only a separate acoustic
verdict settles progress. No extra inference session was added.

### Two-turn controls

The comparison used a 390×844 mobile viewport on desktop Chrome and
WebKit, a synthetic microphone, the local app and an account fixture.
Each call first accepted a fresh English translation, then received a
Spanish utterance. Both models were real. The clock starts at the end of
the second input clip with trailing silence trimmed. The first signal is
the first increase in incoming audio energy while the player is unmuted.
These controls used spontaneous Live audio, without a filler, fixed clip
or a speech instruction after the verdict. The timing excludes physical
speaker output and cannot establish cellular performance. Host load was
variable during this run.

| Second utterance | Browser | First signal, ms | Verdict, ms | Earlier Chrome signal, ms |
| --- | --- | ---: | ---: | ---: |
| Incompatible time reference | Chrome | 1,086 | 2,326 | 3,636 |
| Tense alone | Chrome | 1,682 | 2,402 | 3,284 |
| Question about third-person agreement | Chrome | 1,222 | 2,127 | — |
| Incompatible time reference | WebKit | 1,373 | 2,855 | — |
| Tense alone | WebKit | 1,664 | 2,299 | — |
| Question about third-person agreement | WebKit | 623 | 2,080 | — |

The two matched Chrome cases fell from a median of 3,460 ms to 1,384 ms
(60%). The six personalized replies had a median of 1,298 ms. One of
six started in under one second. A separate complete explanation took
3,227 ms to play its graded completion clip. All seven calls released
successfully. Two simulated interruptions stopped the first prompt
in 180 and 182 ms.

The grammar answers explained subject agreement, and the partial-answer
prompts asked about the verb construction. Both time corrections contrasted
the repeated routine with a single event. The WebKit negative case still
received erroneous partial credit from the independent assessor and did
not advance. An early experiment also exposed a race where an incoming
coaching fragment could become its own assessment context. The app now
captures the prior line at learner speech start.

### Limits and safeguards

Aggressive anticipation sometimes started speech before the learner
finished, or activated the interruption detector. In an intermediate
trial a discarded reply needed 3,897 ms to fall back to verified speech.
The phone can briefly hold an early reply in a running audio context,
discard it on prolonged speech, and keep the original microphone active.
The timing table measures the direct path. Mocked tests cover release
after a quiet interval, expiration, interruption and graph teardown.
The app also blocks reopening a rejected line at speech stop.

After the comparison the broker gained an additional consistency check
for an explicitly named English tense in Spanish or English. When the
accepted wording matches one reference tense and the reported declaration
contradicts an accepted tense judgment, it withholds the contradictory
batch as uncertain. The grader's own account missed a discrepancy in a
WebKit rerun. The broker now checks the independent transcript for that
same item if it arrived before the verdict. The check cannot grant credit,
mark a learner wrong or infer pronunciation. It cannot catch every
semantic mistake, including an inaccurate account of what was heard.

In the final stress check with that transcript guard, a WebKit time
correction started at 1,108 ms. The assessor treated it as a question
and granted no credit. Chrome started the corresponding correction at
971 ms, yet its assessor accepted the incompatible explanation and
advanced. A partial reply fell back to directed audio at 8,723 ms
after a verdict at 8,061 ms. Host load was high. The sample does not
isolate a cause for the delay or the erroneous acceptance.

The subsequent change uses the wording the audio grader accepted for
the explanation rubric, even if a different caption arrives first.
It closes a reproducible ordering race. The remaining rate of semantic
misclassification is unknown. The last change was checked with fixtures,
without another paid call. The preceding full check passed 800 Node
tests and 29 content tests with 103 skipped Node tests. The final focused
run passed 64 tests, including disagreement between caption and grader.

## Fixed speech and compact lesson turns

### Time from learner speech to tutor audio

The next local run used the same four synthetic inputs and real provider
models as the previous Chrome run below. A fresh 390×844 touch viewport
opened each call. The app used a test account fixture, a local broker and
real GPT-Live 1.1 with the GPT-Realtime 2.1 assessor. The first signal
is a rise in unmuted incoming WebRTC energy for native speech or the
first non-silent Web Audio samples in a running local player. Neither
measurement includes phone speaker latency. All times are milliseconds.

| Chrome scenario | Click to ready | End to audio commit | End to verdict | End to first signal | Previous first signal |
| --- | ---: | ---: | ---: | ---: | ---: |
| Correct translation | 1,188 | 837 | 1,902 | 1,986 | 3,319 |
| Incorrect translation | 1,029 | 825 | 1,957 | 2,040 | 3,410 |
| Three isolated verb forms | 1,016 | 809 | 1,853 | 1,934 | 3,565 |
| Different verb | 1,062 | 905 | 2,329 | 2,433 | 3,487 |

Median time to the first signal fell from 3,449 to 2,013 ms (42%).
The gap after the verdict was 81–104 ms. One run per case cannot
establish typical cellular or device performance. Only the correct
translation advanced. The correct forms earned three pronunciation
credits and the wrong verb earned none. WebKit repeats on the incorrect
translation, correct verb and different verb took 2,019, 2,186 and
2,491 ms respectively. The remote player stayed muted throughout each
local reply.

Speaking over the Chrome reply stopped its source in 123 ms. A subsequent
native repeat produced a signal in 875 ms. In WebKit a tap stopped the
source in 1 ms, mute and unmute worked and a native repeat took 1,435 ms.
Deliberately aborting the WebKit file request produced one native reply
in 3,982 ms without overlapping audio. A spoken hint request on Chrome
used native speech in 1,000 ms without requesting a clip. All 13 calls
in this first batch, including two inconclusive explanation attempts,
released successfully. Separate browser checks used mocked speech and
transport for 12 practice layouts, call lifecycle and four navigation
layouts, including 320 px width.

### Speech assets

The nine fixed Spanish lines in `src/voice/tutor-cues.ts` were rendered
with the Calandria voice of `gpt-live-1.1` in isolated Live sessions
with silent input and storage disabled. The assets contain no learner
audio. The output transcripts and an independent unprompted transcription
of each encoded file matched the wording, ignoring punctuation, spacing
and case. The code pins SHA-256 integrity values for the mono 24 kHz
AAC-LC files. Their combined size is 192,305 bytes. Only the chosen
line is loaded on demand (12,352–30,402 bytes). A repeat can reuse a
decoded buffer. Slower repeats, personalized prompts and fallback use
Live. The local player skips new loads when Data Saver is reported
and abandons startup after 280 ms. See the [integration notes](../voice-integration.md).

### Request sizes

The comparison used UTF-8 JSON request bodies with a 36-character lease
receipt, a short Spanish sample question, the first authored translation
where applicable and no preceding tutor line. It exercised 393 English
and French sentences, 50 visible verbs and 150 reviewed picture choices.
The phone sent 1,293,017 bytes across 4,337 cases, down from 31,723,025
bytes (95.9%). Long questions and prior lines can change the result.
These counts exclude headers, downloaded audio, WebRTC traffic, server
responses, model token charges and other call costs.

| Additional request type | Cases | Previous median bytes | New median bytes |
| --- | ---: | ---: | ---: |
| Spoken conversation | 1,379 | 8,033 | 303 |
| Typed question | 1,379 | 6,476 | 318 |
| Hint | 986 | 6,591 | 248 |
| Explanation | 393 | 7,986 | 375 |
| Remaining verb assessment | 200 | 9,389 | 284 |

The initial transport comparison reconstructed identical provider requests
on the server. A subsequent change narrowed the explanation request
when the actual accepted translation is available. Across those 393
fixtures the median server-to-assessor JSON command fell from 7,923 to
3,461 bytes. Other detailed requests retain their original instructions.
Translation and pronunciation already used the compact path described below.

### Oral explanation controls

The original open-ended rubric returned three uncertain judgments on
both synthetic English explanations and a complete Spanish explanation.
The first focused prompt improved Spanish but rejected a correct English
analysis of subject and verb. The final prompt accepts an accurate spoken
analysis of agreement without requiring spelling. The following four
Chrome calls each began by accepting a fresh translation of the bread
sentence. Each used a real provider, a synthetic second utterance and
the original audio item for grading. Each released successfully.

| Explanation | Credited parts | End to verdict, ms | End to first signal, ms | Reply |
| --- | --- | ---: | ---: | --- |
| Complete in English | All three | 2,482 | 2,549 | Completion clip |
| Complete in Spanish | All three | 2,596 | 2,674 | Completion clip |
| Incompatible past event | None | 2,333 | 3,636 | Personalized Live |
| Tense name alone | Tense only | 2,089 | 3,284 | Personalized Live |

The incomplete and wrong answers left the exercise open. The partial
answer left two obligations uncertain. The earlier Spanish control took
3,869 ms to ask for clarification on the same input. Grading changed
alongside delivery, so that comparison includes different reply types.
These cases do not establish accuracy across speakers or languages.

The final local `npm run check` passed 783 Node tests and 29 content tests,
with 103 Node tests skipped. Type checking and the production build passed.

## Follow-up optimization on GPT-Live 1.1

The follow-up kept Calandria and one WebRTC microphone stream. It shortened
the requests and replies used for translation and pronunciation, retained
the full acoustic assessor and measured the effect of alternatives. The
first Live migration and original Realtime baselines are preserved below.

### Real provider, synthetic voice

The final local set below used a 390×844 mobile Chrome viewport and the same
synthetic clips as the first migration. One row used WebKit. Application
persistence and identity were simulated. All nine calls, including the
silent restart, used real GPT-Live 1.1 and GPT-Realtime 2.1 and received a
successful release. The spoken reply column uses the first increase in
unmuted incoming energy after the learner finished. Interruption runs from
the start of overlapping learner audio until local mute. All values are
milliseconds. These are individual observations on a local development
connection. They exclude physical microphone permission and speaker delay.

| Scenario | Click to ready | End to verdict | End to speech | Interruption | Repeat |
| --- | ---: | ---: | ---: | ---: | ---: |
| Verb hint | 1,101 | 2,036 | 857 | 133 | 1,013 |
| Silent restart | 976 | — | — | — | — |
| Verb hint, second run | 990 | 2,030 | 1,182 | 173 | 1,431 |
| Sentence hint, WebKit | 1,000 | 2,042 | 1,037 | 115 | 1,235 |
| Sentence hint, Chrome | 1,022 | 2,042 | 1,140 | 135 | 1,328 |
| Three isolated verb forms | 1,026 | 2,311 | 3,565 | — | — |
| Different verb | 1,059 | 2,563 | 3,487 | — | — |
| Correct translation | 1,214 | 2,149 | 3,319 | — | — |
| Incorrect translation | 1,067 | 2,162 | 3,410 | — | — |

The median for the four graded replies fell from 3,983 ms in the initial
Live pass to 3,449 ms. A separate rerun of the original full-model
configuration measured 4,065 ms. Across all three iterations of the compact
format the 12 graded replies ranged from 3,087 to 4,252 ms. Other test
runs took up to 2,102 ms to connect. Model and network variance matter.
The correct translation alone advanced. Three correct verb forms received
three pronunciation credits and the wrong verb received none. The four
final native repeats matched the approved line. The final cancellation
change for an abandoned gesture was tested separately without inference.

An intermediate run disconnected during a native repeat. A correctly
correlated question with an empty checklist carried a sixth field.
The broker now projects only conversational fields in that case, never
grading data. An invalid assessment for an already answered native turn
settles its obligations as uncertain without tearing down the spoken answer.
Subsequent checks included the same interruption, a restart and both modes.

### Tradeoffs tested

- The isolated model and silence comparison used 20 paid browser calls.
  The mini model was faster but accepted wrong verb forms on the negative
  control and treated the erroneous translation as a question in both
  silence configurations. The full model gave no credit on either negative control.
- Reducing VAD silence from 380 to 280 ms saved about 65 ms at the median
  on four full-model controls. With extra pauses of 100 or 160 ms in the
  verb list the shorter setting split a single attempt into two or three
  assessments. The 380 ms configuration preserved one turn in both trials.
- With identical 36-character receipt and 29-character audio ID fixtures,
  serialized request bodies fell from 3,004 to 223 bytes for the bread
  translation and from 3,835 to 332 bytes for all seven oral targets for
  the visible verb. This compares one HTTP JSON body, excluding headers,
  response, microphone stream and model traffic. The broker supplies the
  rubric and validates each reported target before expanding grouped results.

### Touch and lifecycle checks with a simulated provider

Seven Chrome starts used a 100 ms touch hold and 160 ms of injected delay
on readiness, revision, allocation and SDP routes. Median touch-down to
ready fell from 644 to 497 ms. Seven hangups with 160 ms injected on each
of report, read, stop and release went from 492 to 330 ms until Start was
enabled. No permission, allocation or release retry occurs on touch-down.
These simulated timings describe request overlap. They exclude real provider
latency. Cancelled gestures abort both outstanding preflight reads.

The final `npm run check` passed 765 Node tests and 29 Python tests, skipped
103 opt-in cases and built the app. The practice helper covered 12 mode
and viewport pairs plus lifecycle.
The tense and written helpers passed 51 and 12 checks. Regression tests
also exercise speech that arrived before readiness, two approved lines
with the same opening, repeated microphone timestamps, cancellation
and malformed or duplicate evidence. Physical devices, production traffic,
uncontrolled background noise and general acoustic correctness remain open.

## GPT-Live 1.1 migration

These local observations supersede the earlier Realtime-only implementation
below. Tests used a 390×844 Chrome touch viewport, synthetic English speech
and a continuous Web Audio microphone. Auth and application persistence were
simulated. The browser exchanged real SDP with the loopback broker and carried
one Live WebRTC stream. The provider confirmed GPT-Live 1.1 and Calandria.
The real server-side assessor received the same caller audio through the
Live sideband. There was no physical microphone or device in these tests.

Ready is measured from the call tap to the enabled microphone control.
Speech latency starts at the end of the synthetic learner utterance and
stops on the first increase in inbound audio energy while the player is
running unmuted. It is not a measurement of sound at the speaker. Sampling
interval was about 40 ms. Interruption is the time from the start of
overlapping learner audio to the browser muting the player. All values are
milliseconds from individual runs, not guarantees or percentiles.

| Scenario | Ready | First audible signal | Interruption | Second audible signal |
| --- | ---: | ---: | ---: | ---: |
| Verb hint and slower repeat | 1,152 | 1,083 | 200 | 1,229 |
| Sentence hint and slower repeat | 1,323 | 1,022 | 182 | 1,395 |
| Final verb hint and slower repeat | 1,434 | 1,084 | 142 | 1,417 |
| Immediately restarted call | 1,513 | — | — | — |
| Correct translation | 1,151 | 3,617 | — | — |
| Incorrect translation | 1,212 | 4,029 | — | — |
| Three isolated verb forms | 1,340 | 3,937 | — | — |
| Different verb spoken in the same exercise | 1,334 | 4,318 | — | — |

Two additional WebKit runs used the same broker, synthetic microphone
and 390×844 mobile emulation. The sentence hint and repeat took 1,040
and 1,472 ms with a 198 ms interruption, then 1,068 and 1,402 ms with a
182 ms interruption. Ready took 1,275 and 1,051 ms. An immediate restart
took 1,203 ms. One earlier WebKit connection timed out after SDP exchange
before the data channel opened. Local media stopped and the release returned
HTTP 200. No automatic retry ran. The successful WebKit samples required
fresh starts. These results do not establish reliability on a physical iPhone.

The first verb hint previously took 3,700 ms in the Realtime-only pass.
A direct Live reply can begin before both transcription and assessment
finish. In the last verb probe it started 843 ms before the verdict.
Questions created no positive or negative evidence. In one earlier sentence
probe the repeat diverged from the reviewed wording and was cut off. The
protocol now lets the validated reply take over when a native line diverges.
Injected tests cover both verdict orders and distinguish user interruption.
Subsequent native repeat probes matched the approved line. The semantic
quality of ordinary conversation and real-world accent variation remain
open evaluation questions.

Graded responses still await the audio verdict. The correct and incorrect
translation probes reported 23 and 27 input audio tokens respectively,
advanced only the correct translation to explanation, and played the
validated lines. The first isolated-form test returned uncertainty. With a
focused acoustic rubric, “buy, bought, bought” produced three clear accepted
pronunciations and no other credits (23 input audio tokens). With the same
exercise, “walk, walked, walked” earned no credit (26 input audio tokens).
The assessor can omit unattempted forms, which the app keeps uncertain.
One synthetic phrase cannot establish general pronunciation accuracy.

The session, assessment and release endpoints returned successful statuses
in the measured runs. No audio, provider secrets or raw session IDs are
included here. Costs were not reconciled against billing. The conversation,
parallel assessor and transcription are billable independently.

### Verification for the migration

- `npm run check` passed 746 Node tests, skipped 103 opt-in cases, passed
  29 Python tests and built the TypeScript/Vite application.
- The separate PostgreSQL 17 run passed 91 tests across 19 files, including
  owned stream access, foreign-account denial and restart recovery. It used
  fixture identities and simulated inference in a disposable database.
- Browser checks with simulated Live events covered four viewport sizes,
  touch interruption, microphone cleanup, streamed assessment, navigation
  and restored work. The past-tense matrix included 39 connected and 12
  offline checks. The written sentence suite covered 12 scenarios.
- Eight opt-in Chrome tests passed for persisted lessons, navigation, phone
  layout and exercise flows. A separate WebKit fixture pass at 390×844
  covered three modes, tap interruption and the connection lifecycle.

## Earlier Realtime-only pass

### Measured startup

Seven taps per revision in Chrome used identical simulated delays of 140 ms
per readiness check, revision read and allocation, plus 150 ms for microphone
startup. The median time from tap to SDP request fell from 607 ms (602–613)
to 312 ms (309–315). The first two reads overlapped. Media then started while
allocation was pending. No remote negotiation is included in this measurement.

### Realtime WebRTC

Chrome ran the lesson UI at 390×844 with touch emulation and synthetic
English speech on a continuous Web Audio stream. A local harness used the
repository browser fixture for accounts and lesson services, forwarded SDP
to the standalone server without the simulated segment, and measured the
native peer, data channel and remote audio track. OpenAI Realtime was live.
The browser did not receive any API key or use a physical microphone.

Ready means the UI enabled microphone controls after the data channel opened.
Reply times start at the end of the synthetic utterance and stop at the first
nonzero change in incoming audio energy while the player was running and
unmuted. Stats were sampled about every 40 ms. Interruption runs from the
start of overlapping synthetic speech to local mute. All times are milliseconds.

| Probe | Tap to ready | First reply | Mute on interruption | Reply after interruption |
| --- | ---: | ---: | ---: | ---: |
| Original verb call | 1,813 | 5,925 | 196 | Unavailable |
| Updated verb call | 1,086 | 3,700 | 240 | 3,465 |
| Updated verb restart | 1,242 | No speech sent | — | — |
| Updated sentence call | 1,129 | 3,827 | 201 | 2,970 |
| Correct spoken translation | 1,141 | 3,129 | — | — |
| Incorrect spoken translation | 1,221 | 3,711 | — | — |

These are individual observations on a local connection. The original
second-turn energy observer counted residual audio during the interruption,
so that value is excluded. The updated probes require fresh energy after
the second input ends. In both interruption probes the provider cleared its
buffer, the next answer played, and its reported transcript matched the
requested line. This does not establish exact delivery for every response,
subjective voice quality or the absence of echo on a phone.

All five updated probes returned HTTP 200 on release. The browser closed
media locally. One broker confirmation took 5,278 ms. A subsequent immediate
start still waits for an outstanding release to avoid overlapping paid calls.
Neither HTTP status nor reported tokens establish the billed amount.

### Assessment checks

An intermediate text-only forced result reported zero input audio tokens
even with a valid audio item reference. Changing the timing or disabling
auxiliary transcription did not resolve that observation. The updated
assessment uses the audio modality with a forced result function, and
keeps playback muted until a separately requested speech response. The
translation probes reported 23 and 26 input audio tokens respectively,
and zero output audio tokens for the function. The focused initial
translation prompt omits reference answers and unrelated grammar rules.
The provider accepted the authored example and the app advanced to
explanation. The wrong control stayed in translation with a reviewed cue.
This pair is a sanity check, not pronunciation or multilingual calibration.

GPT-Realtime 2.1 mini was also tried during development. A short question
in verb practice was slower with that configuration. These samples do not
rank models in general. The selected model remains `gpt-realtime-2.1`.
GPT-Live 1.1 was listed for the configured account. This test did not
replace the Realtime broker or run a separate Live session.

### Local regression checks

- `npm ci` ran in an isolated copy using the unchanged lockfile. In the
  working tree, `npm run check` passed 704 Node tests, skipped 103 opt-in
  cases, passed 29 Python tests and built the TypeScript/Vite application.
- The practice browser helper covered three modes at 320×640, 390×844,
  844×390 and 1024×768. It checked the interrupt target, stable call bar
  height, mute, cancellation, navigation, release and restart. The startup
  failure helper covered 16 simulated errors.
- The tense and written-sentence helpers passed 51 and 12 checks respectively.
  Their injected result fixtures now account for input audio tokens and
  explicitly finish the simulated spoken cue before advancing.
- The final error-race changes prevent a stale playback rejection or a
  superseded malformed assessment from tearing down a newer turn. They
  were verified with deterministic tests after the live probes. Browser
  lifecycle checks were repeated with intercepted media and HTTP.

Remaining checks include a physical phone, microphone permission and audio
routing on iOS and Android, cellular handoffs, real authenticated production
latency, and bilingual pronunciation evaluation.
