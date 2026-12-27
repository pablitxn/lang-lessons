# French tutor call and Phoenix verification · 2026-12-27

## Allocation failure

The original alert came from the lesson lifecycle. Several failures used
the same message, including a rejected allocation and a missing stop
receipt. Tracing was off at that time, so the exact HTTP result of the
reported click is unknown.

Read-only inspection found a French sentence call with a terminal broker
receipt and no corresponding client stop. On an isolated PostgreSQL 17
database, the previous start path returned 409 when a broker hangup left
the lesson segment open even though the current call state was `none`.
This was reproducible without a provider request.

The new start path retires a segment only when the owner, session, segment
and epoch match an ended or rejected receipt. A lost allocation reply has
a separate explicit recovery path tied to the original operation. A new
call still requires a learner gesture. Existing reservations, active calls,
stale requests and other tabs' pending allocations remain protected.

## Direct conversation with real providers and synthetic speech

The earlier implementation instructed Live to remain silent during most
verb and translation turns. When the assessor returned no usable coaching
line, the app could direct Live to repeat the same authored cue. A historical
trace contained three directed playbacks 3,170, 2,217 and 2,835 ms after
the corresponding speech-stop notifications. It contained no dialogue, so
it cannot establish what was said.

The new implementation uses spontaneous Live speech in every stage. Chrome
used one actual WebRTC connection per call, synthetic Spanish and French
clips, an isolated local broker and fixture accounts. The provider confirmed
`gpt-live-1.2`, Calandria and high speech eagerness. No physical microphone
or learner progress was used.

| Probe | Spoken turn | End of input clip to first unmuted signal | Observed speech stop to playback authorization |
| --- | --- | ---: | ---: |
| Photo, adapter | How does the picture relate to the verb? | 1,443 ms | 452 ms |
| Photo, adapter | Why not “to bite”? | 1,212 ms | 46 ms |
| Photo, adapter | What is a participle? | 1,199 ms | 4 ms |
| French sentence, built application | How can I make a more polite request? | 1,366 ms | 242 ms |
| French sentence, built application | Order a coffee in French | 1,504 ms | 453 ms |
| French sentence, built application | Why does it sound more polite? | 1,116 ms | 159 ms |

Both calls started quietly. The three photo replies discussed the scene,
the difference between a bite and a whole action, and a grammar example
with a different verb. In the built app, Chrome clicked the actual call
button at 893 × 930, retained the French draft and released the synthetic
track on hangup. The fixture handled account and lesson HTTP. The voice
broker, Live and the assessor were real. The harness deliberately spoke
over long replies or ended the call after a bounded listening window.
Response length still varied.

In another run the player muted the prior reply 116 ms after the injected
interruption began. Live answered a question about the final sound in
`manger` and discussed a new example. A previous run had disconnected
after an incomplete grade when only example sentences and meaning remained.
Committed sentence attempts now use the same compact verb assessment.
Invalid results leave attempts uncertain and do not close a healthy call.
An earlier grading run also rejected a valid French compound past. After
clarifying the acoustic rubric, the repeat accepted the participle sentence.
One success cannot establish general grading accuracy.

Phoenix readback confirmed three unbuffered `discussion` spans for each
of the two tabulated calls. Each opened before the corresponding grade.
The WebRTC energy sampler reported 167–286 ms from gate to signal across
the six turns. Each call exported 13 spans including lifecycle end, with
zero exporter failures or drops. Both final hangups returned HTTP 200.
Two earlier isolated probes closed the browser before receiving the
release response. Upstream hangup later returned 404. Those runs did
not verify the broker's close confirmation. The final harness waited
for the response and checked the broker confirmation explicitly.

The probes sampled a playing, unmuted track every 10 ms. These measurements
do not include a physical speaker, and the historical trace used different
inputs. Speech-stop notification already includes detection and transport
time. It is not the end of the actual utterance.

## Replies cut short in French photo practice

The original two photo calls had only start-of-playback metrics. They
confirmed that a signal arrived, but could not identify the cause of the
reported cut. New reports keep the end reason, open interval and time
between first and last signal in the same span. No transcript is exported.

Two local WebRTC peers in Chrome reproduced three ways the old player
could mute the rest of an answer. A 180 ms mic burst caused a mute at
463 ms, a pause caused a mute at 1,612 ms and a second isolated VAD onset
caused a mute at 302 ms. The remote signal continued in all three cases.
The updated player kept the final signal unmuted in all three tests and
in eight repeated cases combining a short mic burst with a detector onset.
The sustained speech test still closed the speaker.

A separate real GPT-Live 1.2 probe interrupted the tutor with a synthetic
Spanish question. Waiting for the input caption alone allowed 1,658 ms
of overlap in one run. With a new onset plus sustained microphone energy,
the next two runs measured 532 and 883 ms. One of these exposed another
failure. The last words of the same question arrived well into an early
reply and the app closed it after 157.5 ms. Replaying those media timestamps
in a regression test reproduced the extra close and reopen. After grouping
adjacent input fragments the test kept one speaker opening. A repeat call
finished the comparison of the endings of three French forms.

The final built-app test clicked the call button at 893 × 930 on
`fr-decouvrir` with a fixture account, synthetic speech and the real
broker, Live and assessor. The first turn included a 180 ms mic burst.
All three replies used the direct discussion path. No unmuted signal was
lost to a mid-reply mute in the sampled intervals.

| Synthetic question | Clip end to first unmuted signal | First to last unmuted signal |
| --- | ---: | ---: |
| How is this picture related to the verb? | 1,213 ms | 4,259 ms |
| What does participle mean? | 1,112 ms | 5,730 ms |
| Can I have a hint without the answer? | 1,213 ms | 5,780 ms |

Phoenix readback confirmed three openings, two retired on the next
learner turn after more than two seconds of silence and one at hangup.
The exporter reported 13 spans with no failures or drops. Hangup returned
HTTP 200 and the browser stopped the synthetic track. The independent
10 ms browser sampler and the 50 ms telemetry sampler use different
signal thresholds. Neither measures a physical speaker, a real room's
echo or typical latency across users.

## Earlier scripted playback baseline

A local probe ran the application's WebRTC adapter and broker in Chrome.
It used a fixture account, an isolated broker, a 45-second limit, one Live
session and the real silent assessor. The task was the French conditional
restaurant sentence `fr-sentence-conditionnel-present-exp-g1-v1`. The
learner clips used synthetic French and Spanish speech. The probe did not
access a physical microphone or change saved learner progress.

Live creation returned HTTP 201 in 803 ms. The `session.started` event
confirmed `gpt-live-1.2` and Calandria. The adapter was ready in 1,378 ms.
The assessor used `gpt-realtime-2.1`. Hangup returned HTTP 200 in 229 ms.
Chrome reported 1,236 inbound audio packets and zero lost.

Times below are milliseconds from the scheduled end of each input clip.
The last column comes from the playback path reported to Phoenix.

| Turn | Speech stop observed | Playback authorized | First output signal | Assessment returned | Path |
| --- | ---: | ---: | ---: | ---: | --- |
| Translation | 902 | 2,088 | 2,328 | 2,087 | preview |
| Question | 1,001 | 1,082 | 1,306 | 2,107 | discussion |
| Explanation | 763 | 1,811 | 1,871 | 2,203 | discussion |

The translation cue was requested at 905 ms. Its first matching caption
arrived at 1,644 ms and the browser held the reply silently for about
443 ms until the assessor accepted the translation. The question and
explanation could play while assessment was still running. The question
earned no credit. The explanation supplied evidence for tense, structure
and contextual meaning.

The probe sampled the playing unmuted remote track or the Web Audio
signal downstream of the gain node every 10 ms, using an absolute sample
threshold of 0.018. Browser scheduling, clip padding and speech detection
affect these numbers. They do not measure acoustic speaker output or
predict hardware latency. This is one observation per turn type.

## Phoenix readback

The server-only OTLP gateway delivered a three-span synthetic smoke
trace. The real provider run exported 12 spans in its session trace and
one separate lifecycle end span, with zero exporter failures or drops.
Readback in Phoenix confirmed the session and all three playback paths.
The observed speech-stop to playback authorization intervals were
1,185.6 ms, 81.3 ms and 1,048.7 ms respectively. They exclude the delay
before speech-stop detection and any audio delay after authorization.
The probe marked the session synthetic because it used generated input
and a fixture account. Content capture remained disabled.

## Regression coverage

Run the browser checks against a local dev server with the
[repository browser helper](../../README.md) environment.

```sh
npm run check
npm run test:browser -- 5174
node scripts/smoke-practice.cjs 5174
node scripts/smoke-live-playback.cjs 5174
node scripts/smoke-voice-start-failures.cjs 5174
P4_BROWSER=1 APP_BROWSER_PORT=5174 node --import tsx --test tests/p4-browser.test.ts
```

Chrome rendered the French sentence lesson at 893 × 930 and 390 × 844.
Mock HTTP and media fixtures exercised a 409, server status verification,
scoped recovery, draft preservation, manual retry, live microphone status
during pending assessment and a single hangup. The startup helper also
covered 16 provider rejection and malformed diagnostic cases. These
checks use no paid inference.

The isolated database run passed 47 tests across active practice,
repository data, usage recovery, call history, broker authorization and
direct WebRTC integration. See the [tracing guide](../observability.md)
for the separate export smoke and the Phoenix attributes used above.
