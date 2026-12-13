# Design flows and recovery checks

The [journey map](../ux-flow-review.md) lists 17 flows and their review criteria.
This evidence applies to local work on `codex/refine-practice-ui`, based on
`4fe09c33574d338339c92d9b163d60c32934e721` with substantial uncommitted
changes. The student application, account UI, access setup and administration
were checked together. Separate work on teacher views, interface sounds and
voice transport continued in the same checkout.

During the final QA run, a concurrent integration recorded the changes in
`005215f4f92b8310fd8b27af381cfb44033ce0db`. The local branch and its local
remote-tracking reference pointed to that revision. The integrated app source
matched the final test snapshot. Two database-only integration tests changed
after the snapshot and require a disposable database for execution.

## Scope and handoff

- Shared notices place the recovery action next to the failure. Configuration,
  account lookup, lesson entry and sign-out retries repeat the failed operation.
  A failed exit keeps the existing navigation and save guard.
- Account preferences expose an explicit sync failure and retry the current
  account controller. The microphone test distinguishes missing devices, blocked
  permission and busy hardware. It releases successful streams immediately.
- The progress dialog reads the authenticated current practice on demand. The
  current account, session and mode scope the device's draft lookup. Only the
  number of populated fields is shown. The result is not a score or a history
  of practice across devices. A language mismatch never opens the wrong lesson.
- Submission and activity failures share a retry action. Local drafts remain
  separate. Account setup, profile editing and teacher or administrator read
  panels share the same notice styles. Directory filters apply to the current page.
- No schema migration, credential changes, new dependencies, permanent browser
  keys, real account changes or changes to authorization policy are required.
  This review did not publish code, edit Atlas canonical documents or deploy.

## Integrated snapshot

The final isolated `npm run check` passed 662 Node tests with 101 conditional
skips, 29 Python tests, curriculum integrity, TypeScript and the Vite build.
The main bundle was `index-BbQ9F0Hs.js` with SHA-256
`1ff506d74f953e1d3f4edb1f0b15f611339bfdde9124e8bc0903ae57caca048c`.
The opt-in browser runs below are separate from those totals.

## Local browser evidence

The repository browser helper used installed Chrome and Playwright against
loopback. A temporary copy used `npm ci` to avoid replacing the active project's
dependencies. During development a parallel change imported a sound settings
component before it existed. The final preview included the completed component.
The compiled preview used port 4197. The fixture intercepted API and media
requests, preserved IndexedDB behavior and used local assets.

| Check | Observed behavior |
| --- | --- |
| `node scripts/smoke-design-flows.cjs 4197` | Passed configuration, account lookup, avatar keys, settings sync, microphone checks, latest practice, lesson and draft recovery, language switching, sign-out, login focus and credential policy retries. Synthetic failures did not expose raw error text. |
| `node scripts/smoke-lesson-navigation.cjs 4197` | Direct switching, pending entry, independent saves, retry after a failed flush, keyboard focus, reduced motion, delayed photos, history and catalog scroll passed. |
| `npm run test:browser -- 4197` | Passed at 320 × 640, 390 × 844, 844 × 390 and 1024 × 768, including reflow, modal focus, visibility, saved preferences, history and independent practice. No unexpected errors or external requests. |
| `node scripts/smoke-preferences-layout.cjs 4197` | Passed at 320 × 640, 390 × 844, 705 × 924 and 1024 × 768. Checked visible actions, keyboard selection, scrolling, focus restoration, all ten icons, theme and profile separation. |
| `node scripts/smoke-french.cjs 4197` | Passed language round trips, separate session identities, nine French tense choices, 37 decoded photos and confirmation or cancellation of a language change during a simulated call. |
| Screenshot review | English practice rendered in Chrome with its catalog, modal, lesson and account states. The local gallery covers 13 captures and 17 journeys. Gallery controls, filters, disclosure states and narrow viewport reflow were exercised at 880 and 340 px. |

The host was heavily loaded. Early concurrent development runs exceeded
startup or suite deadlines. Opt-in fixture reruns used serial execution with
longer time budgets in temporary test copies. Browser assertions and application
code were retained. An additional mobile administration check uses the accessible
combobox name to select account status. It verifies focus after clearing filters,
role confirmation and preservation of the new-account draft. On the final
snapshot, the standard opt-in suites passed two credential cases, mobile
administration, P3 access and pagination, profile settings, sentence rewriting
and sentence tools. The verb writing suite emitted all four viewport passes
but exceeded the standard 90-second limit during teardown, including on a
standalone retry. With only the Vite startup and suite deadlines increased
in a temporary copy, it passed on the same final build inputs in 235 seconds
with no failed, skipped or cancelled cases. The repository retains its original
verb writing timeout. All eight browser cases passed across the final runs.

No live provider, real microphone, physical phone, production account, deployed
environment or paid inference was used. Chrome viewport emulation cannot establish
physical keyboard, permission-prompt or device audio behavior.
