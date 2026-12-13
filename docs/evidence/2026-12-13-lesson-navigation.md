# Lesson navigation and loading feedback

## Scope and handoff

This local check used the working tree on `codex/refine-practice-ui` at
`4fe09c33574d338339c92d9b163d60c32934e721` plus uncommitted work. The comparison
baseline was a copy of the working tree before this pass. The final isolated
build produced `index-C8jer-V4.js` with SHA-256
`d3bff2ab406047f37f5fe49fca3450c002939fc8aaa3b2166844b1aadd43eee2`.
Concurrent resource reader edits continued after the snapshot.

For coordinator intake, lesson links reuse the existing routes and exit guard.
Intent can warm lesson code without starting a session. Local draft writes
still precede the independent activity and progress flushes. Navigation waits
for both results, including on failure. Retrying a failed save can resume the
pending navigation. Lesson changes preserve the catalog position and reserve
space for delayed photos. The loader reuses the welcome plane, with a short
display delay and no minimum wait. The interface uses local DM Sans and
Fraunces files with licenses under `public/fonts`. No backend, schema, provider
or deployment change is required for this pass.

## Controlled return to the catalog

Two Vite production previews used the same dependencies and separate Chrome
contexts at 390 × 844 with touch emulation. The browser transport supplied an
authenticated fixture. Each warm return from Verb to All lessons added 140 ms
to the hidden written-activity POST and 140 ms to the recovery GET. Each
sample included exactly one request of each kind. Both builds ran alternately
in the same browser for 12 returns each.

The timer started immediately before activating the back link in the DOM.
It stopped in the first animation frame after a mutation observer found
`.lesson-catalog`. This measures readiness for the next paint. It excludes
physical input delay and does not predict production latency.

| Build | Final round samples in ms | Median in ms |
| --- | --- | ---: |
| Before | 313, 318, 350, 320, 308, 428, 345, 306, 304, 296, 292, 316 | 315 |
| Updated | 182, 190, 191, 168, 168, 162, 161, 160, 164, 161, 181, 173 | 168 |

Rounded median time fell by about 47% in this scenario. An earlier round
measured 293 ms and 161 ms. The timed runs recorded no external requests,
voice starts, console warnings, console errors or page errors.

## Verification

The clean install and build ran in a separate copy to preserve the running
development workspace. Browser checks used the repository helpers, Playwright
and installed Chrome on loopback. The application rendered the English
practice title, lesson catalog and exercise content without a Vite overlay.
Screenshots covered the catalog, a deliberately delayed lesson opening and
the exercise, including a 1280 × 800 desktop view.

| Check | Result |
| --- | --- |
| `npm ci` and `npm run check` | TypeScript and Vite passed. Node passed 641, skipped 99 conditional tests and failed 0. Python passed 29. |
| `npm run test:browser -- 5174` and `npm run test:browser -- 4197` | Development and built preview passed at 320 × 640, 390 × 844, 844 × 390 and 1024 × 768. Covered reflow, themes, persistence, reload and history. |
| `node scripts/smoke-lesson-navigation.cjs 4197` | Direct changes, concurrent saves, intentional HTTP 503 and retry, early return during entry, catalog scroll, restored draft, keyboard focus, reduced motion and stable input position after photo load passed. |
| `smoke-lesson-entry.cjs`, `smoke-practice.cjs`, `smoke-preferences-layout.cjs`, `smoke-french.cjs` under `scripts/` | Passed against the preview. Included canceling and confirming a switch during a simulated call, layout and language changes. |
| Opt-in browser tests | Passed all 9 across verbs, sentences, UX, root navigation, persisted practice and written recovery. |
| `node --import tsx --test tests/p4-lifecycle.test.ts` | Passed all 38 lifecycle cases. |

Chrome rendered the real application, local photos and fonts with IndexedDB.
HTTP and media interactions used fixtures. No physical mobile device, live
provider, real microphone, deployed instance or production account was tested.
