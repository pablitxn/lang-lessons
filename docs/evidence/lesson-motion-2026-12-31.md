# Lesson motion and feedback

On 2026-12-31 the application was tested on `codex/lesson-motion-20261231`
at `ec21b4d9bab3c8552b40e5048245309546c8a05b`, based on
`561df6845817c740321a00b8ef0934497ac9ba80` (the integrated conversation workshop).
The following command identifies the 20-file implementation before this receipt.

```sh
git diff --no-ext-diff --no-renames --binary --full-index 561df6845817c740321a00b8ef0934497ac9ba80 ec21b4d9bab3c8552b40e5048245309546c8a05b | shasum -a 256
# 80e091322740f1543ba6468fd7a7abc67180c1c696521a050e857d3a5bdba586
```

## What changed

The catalog, sign-in and preferences, lesson heading, written practice,
situations and conversation workshop use the existing typography, art and
photographs. CSS handles visual timing. After a mode change the navigation
measures the current positions of both labels, including any reflow. Only the
highlight travels between labels on the same row. The application never waits
for an animation to load a lesson, move focus, save work or close a dialog.
Live regions stay mounted as the displayed line changes. The learner's input
keeps its identity. The check on written progress reflects accepted work only.

No dependency, routing, content, asset, contract, assessment, storage or
provider behavior changed. No shared Atlas document needs a contract update.

## Checks

- `npm ci` and `npm run check` passed. The latter covered type checking,
  content, 29 Python tests, 1,012 passing Node tests with 119 conditional
  skips, and the production build.
- `npm run test:browser -- 5287 4287` exercised the development and preview
  servers in Chromium at 320×640, 390×844, 844×390 and 1024×768.
- `node scripts/smoke-motion.cjs 5287 4287` and the same checks with
  `VOICE_BROWSER_ENGINE=webkit` exercised 320×640, 390×844 and 1080×768 with
  normal and reduced motion. The checks cover a guided turn while typing,
  an incorrect form, editing while the success animation is paused, an
  immediate lesson change and back navigation with the draft preserved.
- Local frame sampling in both engines covered the three languages at
  19 viewport sizes between 280 and 1680 CSS pixels wide. All cover elements
  stayed within the art area. Small viewports such as 320×568 retain vertical
  scrolling. At 320 and 330 pixels wide, completing a Portuguese verb initially
  shifted the heading by 37 pixels. Reserving the seal's space removed the
  shift at all 19 measured widths.
- The lesson entry, navigation, practice, design flows, preferences, resources,
  verb levels, Portuguese, French, written translation, tense, situations,
  conversations, interface sound, voice preference, playback and failure
  helpers passed during integration. The pronunciation and conversation
  origin checks passed in both engines.
- `smoke-session-continuity.cjs` passed on the development server. On preview
  its test-only import of a TypeScript source path initially failed. Repeating
  the checks with the same snapshot reader bundled separately for the harness
  passed without adding source files to the application build.

These are real browser renders with simulated accounts and provider transport.
Viewport emulation, local recordings and synthetic media do not establish
physical device behavior or live provider quality. Deployment is tracked
separately by the release owner.
