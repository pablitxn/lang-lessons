# Entrelinhas local integration receipt

The candidate was tested on 2026-12-30 in the working tree of
`codex/pt-entrelinhas`, based on `a0e4eb8500a39f46ec99fc3a92b5b86a94e2f580`.
There is no release commit or deployment for this receipt.

The Portuguese catalog passes the learner ID to an on-demand workshop.
The [curriculum notes](../../content/pt/README.md#entrelinhas) describe the
exercise data, voice source and storage boundaries. Only the Portuguese
catalog launches the workshop. Other languages will need their own audio,
scripts, controls and editorial review.

## Candidate identification

The 91 files below, excluding this receipt, yielded SHA-256
`b18791729f9e37d741de2d7c3699e97ef3fac3f022e1b62fc25504e2006e4b1f`.
Reproduce the inventory from the repository root.

```sh
LC_ALL=C printf '%s\n' content/pt/README.md src/app/App.tsx src/app/LessonCatalog.tsx \
  src/content/entrelinhas-pt.ts src/content/oral-practice.ts src/features/oral-practice/* \
  public/audio/pt/entrelinhas/*.mp3 tests/entrelinhas.test.ts scripts/smoke-entrelinhas.cjs \
  | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
```

## Local checks

- `npm ci` installed the locked dependencies. `npm run check` passed
  type checking, content validation, 29 Python tests, 1,001 Node tests
  and the production build. The Node runner skipped 117 tests.
- `node scripts/smoke-entrelinhas.cjs 5198 4198` was run separately on
  development and preview. Chrome rendered the workshop at 1280×900,
  390×844, 320×640 and 844×390 in light and dark themes. At 320 pixels the
  dialog also passed a 200% root text size check.
- The browser decoded all 72 local clips. The checks exercised normal and
  slow playback, all three echo pauses, two takes, replay order, stable
  blind playback, pitch display, review persistence, temporary test results
  and practice of missed contrasts. They also covered denial, a late
  permission grant, simulated loss of page visibility, closing during
  capture and releasing tracks and temporary object URLs.
- `npm run test:browser -- 5198 4198`, `node scripts/smoke-french.cjs 4198`
  and `node scripts/smoke-portuguese.cjs 4198` exercised existing lessons.
- A separate offline HTML copy of the workshop ran in Chrome with HTTP
  disabled. All 24 drills, both deck completions, local reload, the
  listening test and the two-intention exercise passed. Another offline
  run disabled media devices, waveform decoding and local storage. Keyboard
  playback, progression and temporary practice marks worked at 320×640.

## Evidence limits

Browser tests used fixture accounts and synthetic microphone input through
the browser's actual MediaRecorder. The reference audio is synthetic.
No physical device, real learner microphone, external voice provider or
production environment was tested. The workshop sends no recordings or
derived measurements to the assessment ledger. A listening result counts
word choices only. Partner reactions and pitch traces are self-study aids.
