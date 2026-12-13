# Tutor call review, 2026-12-13

Local integration on `codex/refine-practice-ui` at base
`4fe09c33574d338339c92d9b163d60c32934e721`, with concurrent local UI work.
No publication or deployment. This review used isolated copies, a disposable
database and synthetic learner speech. The browser never received the API key.

## Live WebRTC observations

Chrome ran the lesson UI with simulated account and learning services, the
application SDP broker, native WebRTC, OpenAI Realtime and synthetic English
speech from the local speech synthesizer. The browser's media source had no
access to a physical microphone. Measurements are single observations during
development, taken before the final corrections. They are unsuitable for
estimating production latency or billing.

| Probe | Start to ready | End of input to assessment | Outcome |
| --- | ---: | ---: | --- |
| Verb, first audio fixture | 7.75 s | Unavailable | Speech start arrived without a speech stop. Hangup returned 200. |
| Verb, continuous media stream | 4.89 s | 5.05 s | Transcription and a structured result arrived. No return speech was observed. Hangup returned 404. |
| Sentence, continuous media stream | 3.97 s | 3.92 s | Transcription and a structured result arrived. No return speech was observed. Hangup and a release retry returned 404 with `call_id_not_found`. |

The last two local peers closed. A provider 404 alone cannot establish the
time billing stopped. The old broker retained the reservation when the call
was already absent. The new recovery rule accepts the exact missing-call
code only for a validated call ID in the current broker lease. Other failures
remain conservative. No further live calls verified the change. The reason
for silence in each provider response remains unconfirmed. A complete live
check still needs audible tutor output, interruption and a successful restart.
Neither French voice quality nor pronunciation accuracy was evaluated.

## Regression coverage

- A second connection repeated event IDs and left fresh oral and typed
  evidence processing. The adapter now owns the sequence across connections.
  An accepted translation stays available for explanation until revision or
  replacement. Tests exercise actual controllers with injected transport.
- In-flight questions, queued speech and interrupted playback now release
  their holds. A late response cannot take over a newer turn. A response ID
  conflicting with an earlier creation event cannot certify an attempt.
- A start waits for a pending hangup before allocating a new segment. The
  authenticated start makes one readiness request per click, down from two.
  A separate availability check still runs on entry. Server tests cover a
  delayed release when another learner holds the current lease.
- Offline comparison against the base protocol used identical fixed IDs and
  input text, the current English and French curricula and all opening oral
  targets. Mean serialized request sizes dropped from 8,591 to 7,930 bytes
  for picture verbs and 8,593 to 7,775 for visible verbs (50 each). Sentence
  translations went from 7,531 to 7,465 bytes (393). Payload sizes do not
  establish a reduction in billed tokens, response time or price.

## Verification

- `npm ci` and `npm run check` ran in isolation. Node passed 661 tests with
  101 conditional skips. Python passed 29 tests. TypeScript and Vite passed.
- Separately, 29 tests passed against disposable PostgreSQL 17 with simulated
  provider access. Two older fixtures now enter the active practice before
  calling or use a sentence translation obligation for the oral event.
  The six suites covered active practice, authenticated broker access,
  direct WebRTC recovery, feedback binding, call history and usage recovery.
  TypeScript passed again after the fixture updates.
- Browser plugin not available. Playwright ran Chrome against the development
  frontend at `http://127.0.0.1:5293/` with the supplied browser transport.
  The practice helper passed all three modes at 320×640, 390×844, 844×390 and
  1024×768, including pause, mute, retry, navigation and cleanup. The startup
  failure helper passed 16 simulated cases. Only screenshot destinations
  changed in the temporary helper copies.
- A separate simulated sentence check at 390×844 and 1024×768 asserted page
  identity, absence of an error overlay, console health, the speaking state,
  the explanation prompt and all three subsequent oral targets after
  interruption. No real provider audio was used for these assertions.
