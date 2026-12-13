# Interface icons, 2026-12-13

Local integration on `codex/refine-practice-ui`, base and HEAD
`4fe09c33574d338339c92d9b163d60c32934e721`. The checks included concurrent
local work. No new commit, release or deployment.

## Scope

`src/ui/Icon.tsx` holds 17 original illustrated objects and 10 directional,
action and feedback marks on a 32-unit SVG grid. The latter inherit foreground
color. Controls own their accessible labels, focus and hit areas. The shared
styles in `src/ui/icon.css` load through the application stylesheet so the
component also works in Node-rendered tests. No icon package or network
request is needed.

Consumers include the home tools, preferences, account forms, voice controls,
writing, exercises and dictionary. The native select chevron follows the same
geometry. The exercise photographs, course artwork and user portraits retain
their existing source and attribution.

## Verification

- Isolated `npm ci` and `npm run check`. Node passed 624 tests and skipped
  98 conditional cases. Python passed 29 tests. TypeScript and Vite succeeded.
- Seven Chrome tests passed across the opt-in profile, UX, sentence review,
  sentence tools, sentence rewrite and verb writing suites.
- Compiled `smoke-browser.cjs` passed four viewports and
  `smoke-past-tenses.cjs` passed 51 scenarios. The final
  `smoke-preferences-layout.cjs` run passed at widths 320, 390, 705 and 1024.
  It checks all six navigation symbols and the minimum control height.
- A separate local rendering check covered light and dark themes, including
  home, preferences and picture practice, with mock accounts and transport.
  Standalone exports of the 27 symbols passed XML and archive checks.

No physical-device or live provider claim. Atlas intake concerns the local
interface only. There are no infrastructure or data contract changes.
