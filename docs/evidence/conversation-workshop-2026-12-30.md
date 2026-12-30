# Conversation workshop integration receipt

The local candidate on `codex/conversas-workshop-ux` was checked on
2026-12-30 against `e1355e7363d4efc2fb916f4f69653564ee84da3a`.
The 27-file patch excluding this receipt has SHA-256
`8f0a79e28482bc07d758a2f2bfa4e01d87eb411c6ba8d99579beef129bbdb8cc`.
To reproduce the inventory at the reviewed commit, run

```sh
git diff --no-ext-diff --no-renames --binary --full-index e1355e7363d4efc2fb916f4f69653564ee84da3a HEAD -- . ':(exclude)docs/evidence/conversation-workshop-2026-12-30.md' | shasum -a 256
```

## Integration scope

The catalog opens one [conversation dialog](../conversations.md). The
Portuguese index links to [Entrelinhas](../../content/pt/README.md#entrelinhas)
at each level. The two practice modules retain separate marks. Opening
the index does not fetch the pronunciation drills or their MP3 files.
The header arrow returns focus to the selected activity. Closing the
dialog returns focus to the catalog.

The integration covers the catalog, dialog header, icons, activity index,
practice and review, local audio presentation, tests and documentation.
It reuses the reviewed photographs and local clips. The learning contract,
routes, global styles, dependencies, persistence schema and providers
are unchanged. The coordinator can use this receipt for Atlas intake.

## Local checks

- `npm ci` installed the locked dependencies. `npm run check` passed content
  validation, 29 Python tests, 1,012 Node tests, type checking and the
  production build. The Node runner skipped 119 conditional tests.
- `npm run test:browser -- 32761 32762` passed four viewport sizes on both
  development and preview. The French, Portuguese and resource helpers
  passed on preview.
- `FULL_MINUTE=1 node scripts/smoke-conversations.cjs 32762` covered 90 guided
  episodes across English, French and Portuguese. Checks included keyboard
  photo expansion, level and focus restoration, retrying the first and later
  turns, a failed coaching request, stale dictation and the full timer.
  `scripts/smoke-conversation-origin.cjs` passed in Chromium and WebKit.
- `node scripts/smoke-entrelinhas.cjs 32762` and the same command with
  `VOICE_BROWSER_ENGINE=webkit` passed at 1280×900, 390×844, 320×640 and
  844×390. Both engines decoded all 72 clips. Checks included 200% root text,
  feedback visibility, imitation, two tones, the twelve-pair listening test,
  a late microphone grant after going back and release of temporary recordings.

The browsers rendered the app and exercised their media encoders. Accounts,
dictation, microphone input and provider responses were fixtures. This receipt
does not attest to physical devices, live voice quality or deployment.
