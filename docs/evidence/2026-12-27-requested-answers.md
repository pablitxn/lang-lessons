# Requested tutor answers and interrupted playback

## Reproduction with simulated captions

The browser can receive an intact stream while the app silences its speaker.
In a Chrome WebRTC loopback with two peers, a synthetic tone and scripted
captions, the previous player authorized the start of a French explanation.
It then rejected the requested participle 307 ms into the test. The browser
still detected 42 samples of incoming activity near the end. The speaker
was muted for all 42. With the change, all 42 observations had the speaker
open. These are polling observations, independent of the codec frame count.

Run `node scripts/smoke-live-playback.cjs 5174` against the local Vite server.
The helper also covers a short acknowledgment, a hint that must withhold
the answer, microphone noise, a pause, a voice activity notification, noise
with a notification and a deliberate interruption.

## Real provider checks with synthetic input

The tests used the compiled application in Chrome, a local broker with a
fixture learner, synthetic Spanish speech and a real GPT-Live 1.2 connection.
No personal microphone or production account was used. The observer compared
incoming audio activity with the speaker state and checked the response
against the authored exercise. The provider can vary its phrasing and timing.

An initial run on *atteindre* delivered a hint followed by the requested
participle and first-person present. An intermediate build still cut off
the repeated request “Decime de nuevo el participio, con un ejemplo corto
en francés” on *enseigner*. The trace showed a content rejection after
139 ms. The player was muted for all 250 incoming activity observations.

The next run reused the same exercise and synthetic requests. The second
turn included a brief extra tone on the microphone track during playback.

| Request | First unmuted signal after the clip | Unmuted observations | Speaker closed on |
| --- | ---: | ---: | --- |
| Participle of *enseigner* | 1,295 ms | 166 of 166 | Quiet |
| Repeat the participle with an example | 1,070 ms | 319 of 319 | Quiet |
| French translation of “Yo estoy en casa” | 1,012 ms | 130 of 130 | Quiet |

These requests did not award progress. Both sessions closed through the
broker. The repeat trace reported 376 received packets during the open
window, zero lost packets and a peak jitter of 1 ms. The test trace was
marked synthetic in Phoenix and Tempo. No audio or caption content was
exported. A normal end reason alone cannot prove uninterrupted playback.
These checks do not reproduce a particular phone, speaker, network or room.
