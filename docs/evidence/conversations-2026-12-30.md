# Conversation suites local integration receipt

## Summary

On 2026-12-30 the LL-CONV-12 integration owner prepared the isolated
`codex/conversation-suites` worktree on
`16f22472998a3175ece555148d094e03d23c27f1`. The [workshop](../conversations.md)
offers 12 activities and 30 topics per course. The very advanced suite
focuses on turn taking, humour, indirect speech and changing social context.

## Scope

A single application writer owns the catalog and dialog integration,
`src/content/conversations/`, `src/features/conversations/`, the shared capture
and playback extensions, the optional conversation broker, and matching tests
and documentation. The patch reuses six reviewed photographs. It leaves the
route table, manifests, contracts, database schema, main progress ledger,
credentials and global stylesheet unchanged. No Atlas changes are included.

The 34-file patch excluding this receipt has SHA-256
`f2d7a33243f979525d5d7789f6eb0726ed398dc3c53855de513d7074250faec8`.
Reproduce it at the recorded candidate commit with a clean checkout.

```sh
git diff --no-ext-diff --no-renames --binary --full-index 16f22472998a3175ece555148d094e03d23c27f1 HEAD -- . ':(exclude)docs/evidence/conversations-2026-12-30.md' | shasum -a 256
```

## Validation

- `npm ci` installed the locked dependencies. `npm run check` passed type
  checking, content checks, 29 Python tests, 1,010 Node tests and a Vite
  production build. The Node runner skipped 117 tests. Nine new tests cover
  the course structure, speech index, forbidden words, storage boundaries,
  review quotations, authorization, contention and aborted requests.
- On local Vite development and preview servers the Playwright helper
  `node scripts/smoke-conversations.cjs 31947` and
  `FULL_MINUTE=1 node scripts/smoke-conversations.cjs 31948` exercised 90
  guided cases per run. Chrome used 1100×840, 390×844, 320×640 and 844×390
  viewports, light and dark themes, and 200% root text at 320 pixels. The
  helpers checked titles, the catalog URL, photos, focus restoration, typed
  replies, dictation, cancellation, review, retry, recall and guided fallback.
  They reported no page errors, unexpected external requests or Vite overlays.
- Browser regression helpers under `scripts/smoke-*.cjs` passed for
  `browser`, `resources`, `lesson-navigation`, `french`, `portuguese`,
  `read-aloud`, `voice-preferences`, `situations` and `entrelinhas`.
  An intermediate run of the existing Portuguese telephone scene stalled on
  turn two. An isolated rerun passed unchanged. The helper now waits for
  the new partner line before entering the next reply. Both development
  and preview reruns passed at 390×844 and 1280×900.
- An external standalone HTML copy loaded the guided workshop in Chrome
  with network access disabled. All three courses opened, displayed local
  photos and allowed keyboard replies and retries. With media, voices and
  persistent storage unavailable, the learner could still practice and
  mark a topic temporarily.

## Risks

Chrome rendered the UI and encoded and replayed audio from a synthetic
stream, including automatic stop at one minute. Account data, provider
transport, speech synthesis and dictation used fixtures. There was no
physical phone or microphone test, paid inference, real provider quality
assessment, remote CI run or deployment. The guided responses are authored.
Only optional improvisation follows arbitrary learner replies. Practice marks
stay in the current browser. No pronunciation score is inferred from text.

## Atlas context

The [parallel integration standard](https://github.com/pablitxn/sysadmin-workspace/blob/main/atlas/ops/standards/pull-request-and-parallel-integration.md)
and [repository handoff](../parallel-handoff.md) apply. The coordinator can
use this receipt for intake. Integration with other branches and validation
of the combined revision remain separate.
