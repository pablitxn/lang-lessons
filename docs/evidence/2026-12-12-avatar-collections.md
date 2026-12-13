# Profile avatar collections, 2026-12-12

Local integration on `codex/refine-practice-ui` with base and HEAD
`4fe09c33574d338339c92d9b163d60c32934e721`. The tested working tree included
concurrent changes. No new commit, publication, migration or deployment.

## Account creation and editing

Both `server/accounts/management.ts` and `server/auth/bootstrap.ts` call
`initialAvatar` inside the transaction that inserts a new user. The server
samples one of 24 portraits uniformly, each with its own default background.
Replaying a managed operation returns its original receipt. Login, credential
setup and profile reads never assign or replace a portrait. Existing users
keep their saved image or their previous fallback.

The picker under `src/features/accounts` offers eight faces per style and six
backgrounds. Switching styles keeps the current position and background.
The profile editor treats the result as a draft until the user saves. Photo
uploads keep the existing bounded raster pipeline.

## Asset maintenance

The profile artwork comes from DiceBear 9.4.3. Micah by Micah Lanier and Big
Smile by Ashley Seo use CC BY 4.0. Lorelei by Lisa Wischofsky uses CC0 1.0.
The source links, licenses and changes are in `src/app/LearningCredits.tsx`
and the SVG metadata. These portraits are separate from the exercise ledger.

The browser loads transparent local SVGs from `public/avatars`. The server
reads a 256 × 256 PNG from `server/accounts/avatars` so account creation
needs neither a rendering service nor a browser. To refresh a preset, render
its SVG at width 256 with its catalog background using `@resvg/resvg-js`
2.6.2. Record the SHA-256 of the resulting PNG bytes in
`src/features/accounts/avatar-hashes.json`. This lets the picker recognize
the initial face without requiring identical SVG rasterization across engines.
Neither artwork package is required at runtime.

## Local checks

- `npm ci` and `npm run check` in an isolated source copy. Node passed 624
  tests and skipped 98 conditional cases. Python passed 29 tests. TypeScript
  and the Vite build passed.
- `node --import tsx --test --test-concurrency=1` with the management,
  account profile, credential links, auth and credential HTTP suites against
  a disposable PostgreSQL 17 instance. All 23 passed, including all managed
  roles, initial administrator creation and retries after changes or removal.
- `PROFILE_SETTINGS_BROWSER=1 node --import tsx --test tests/profile-settings-browser.test.ts`
  passed with the fixture account. `scripts/smoke-preferences-layout.cjs`
  passed on the compiled app at 320, 390, 705 and 1024 CSS pixels wide.
- An additional local Chrome check round-tripped 144 face and background
  combinations. The largest PNG was 14,691 bytes. Five simulated viewport
  cases exercised account photos, style changes, save and reload with mocked
  HTTP responses in English and Spanish. No physical device or provider test.

Atlas intake for the coordinator covers local account creation and profile
customization. No infrastructure changes are needed for the database schema.
Server packaging must include the portrait directory and its hash index.
