# Learner app icon preferences, 2026-12-13

Local EN-WP-01 integration on `codex/refine-practice-ui` at base and HEAD
`4fe09c33574d338339c92d9b163d60c32934e721`, including concurrent working
tree changes. This follow-up supersedes the default artwork in the earlier
website icon receipt. There is no new commit, publication or deployment.

## Behavior and scope

- The learner Appearance section offers ten designs, with Dúo as the default.
  Selecting one updates the header and document icon links. Exiting the
  learner workspace restores the default. Profile avatars remain independent.
- `src/contracts/settings.ts`, the settings stores in `src/platform/` and
  `server/accounts/preferences.ts` handle a bounded icon ID in existing v1
  settings. Missing IDs default to Dúo. Older clients can save other fields
  without replacing an existing choice. No database migration is required.
- `src/app/{App,Preferences}.tsx` and `src/ui/{BrandMark,AppIconPicker}.tsx`
  use `src/ui/app-icons.ts` and `src/ui/app-icon-picker.css`. The default
  files in `public/` and alternatives under `public/app-icons/` use the
  selected SVGs, 16/32/48 px ICO files and 180 px touch icons. Raster
  exports used resvg 2.6.2 in isolation. No new application dependency.

## Local verification

- An isolated `npm ci` and `npm run check` passed with 628 Node tests, 99
  conditional skips, 29 Python tests, type checks and a successful build.
  The settings tests cover offline edits, cache migration and conflicts.
- All nine tests in `tests/account-preferences-backend.test.ts` passed
  separately against disposable PostgreSQL 17, including legacy writes,
  invalid icon IDs, account isolation and explicit reset.
- The compiled `scripts/smoke-{browser,french,preferences-layout}.cjs`
  suites each passed at four viewport sizes in Chrome with mocked HTTP.
  The preferences suite checks the ten choices, the header, all three icon
  links, the avatar, reset and persistence after reload at 390 px.
- Additional Chrome checks decoded all 30 local assets, selected each
  design and exercised arrow keys, light and dark themes and mocked logout.
  Mobile layouts used CSS viewport emulation. Physical devices and installed
  home-screen shortcuts were not tested.
