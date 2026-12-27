# GPT-Live 1.2 tutor timing · 2026-12-27

Local working tree on `codex/live-1-2-tutor` based on
`7ee5cd0ad7cbe50213f1714fc2918ebc1787f3dd`. The candidate covers the voice
adapter, playback, lesson protocol, broker, instructions and app preferences.
There is no published candidate or deployment in this receipt.

## Real provider, synthetic learner

A temporary local Chrome probe drove the adapter and broker over WebRTC.
It used GPT-Live 1.2 with Calandria, the real oral assessor and trimmed
synthetic speech for `sentence-ps-bread`. Each call had a 45-second limit.
All four sessions returned HTTP 201 on creation and 200 on hangup.
The first probe read the wrong assessment field and could not advance the
lesson. The table excludes that run. Each column represents one call.

| Interval in milliseconds | Base | Connection and instructions | Parallel cue |
| --- | ---: | ---: | ---: |
| Adapter connect to ready | 1,021 | 998 | 897 |
| Translation to invitation to explain | 3,241 | 3,170 | 2,039 |
| Question about third-person agreement to reply | 1,102 | 1,187 | 1,038 |
| Naming the present simple to reply | 1,301 | 1,001 | 1,039 |
| Full explanation to reply | 2,943 | 2,533 | 1,755 |

Setup excludes login, readiness checks and the human permission prompt.
Turn times start at the scheduled end of each learner clip. The probe
sampled every 10 ms for a signal above 0.018 absolute amplitude on the
playing, unmuted remote track or after the Web Audio gain node. It did
not measure physical speaker output, intelligibility or voice preference.
This sample cannot establish typical performance or isolate network variance.

After the translation, the base received the verdict at 2,041 ms, requested
the cue at 2,042 ms and received its first caption at 3,028 ms. The candidate
requested the cue at 846 ms, buffered it at 1,743 ms and received the verdict
at 1,808 ms. The first released signal followed at 2,039 ms. A discarded cue
can still incur output cost. Without running Web Audio the adapter waits
for grading before requesting the cue.

In the last call the question earned no credit, naming the tense earned
only tense credit and the final explanation satisfied structure and meaning.
The assistant was still marked active when the probe started the next clip
after the question. Local interruption cleared that state in 175 ms.
This measures app state, not acoustic silence. The final shorter discussion
prompt and additional guards for help requests, pending questions and stale
prefixes were checked offline after this call.

## Offline and browser checks

- `npm ci --prefer-offline --no-audit --no-fund` and `npm run check` passed.
  Node reported 857 passes and 104 skips. Python reported 29 passes.
  Type checking and the production build passed.
- Chrome with simulated transport passed `npm run test:browser -- 4217`,
  `P4_BROWSER=1 APP_BROWSER_PORT=4217 node --import tsx --test tests/p4-browser.test.ts`,
  `node scripts/smoke-practice.cjs 4217` and
  `node scripts/smoke-voice-start-failures.cjs 5217` on local preview and dev
  servers. Coverage includes cancellation, explicit retry, lost microphones,
  interrupted feedback and changing voices for the next call.
- A local Playwright check of the voice selector at 320×640, 390×844 and
  1024×768 verified the next session request, reload reset, no horizontal
  overflow and no page errors. This used simulated media and broker responses.
- A synthetic signal in Chrome and WebKit stayed silent before release at
  100, 600 and 1,250 ms, then played. Discarding at 400 ms produced silence.
  Neither the alternate voices nor a physical phone or Bluetooth headset
  were evaluated with the real provider.
