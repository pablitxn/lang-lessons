# Website icon, 2026-12-13

Local integration on `codex/refine-practice-ui` at base and HEAD
`4fe09c33574d338339c92d9b163d60c32934e721`, including concurrent working
tree changes. No commit, publication or deployment.

`public/favicon.svg` is the original speech bubble and paper airplane mark.
`index.html` links it, a 16/32/48 px ICO fallback and a 180 px Apple touch
icon. The latter has a cream background and inset artwork. Both raster assets
were rendered with resvg 2.6.2 in a temporary workspace. The application has
no new dependencies. `src/ui/BrandMark.tsx` uses the same SVG next to the
localized header, login and credential page titles.

An isolated `npm ci` and `npm run check` passed with 624 Node tests, 98
conditional skips, 29 Python tests and a successful build. The compiled
`scripts/smoke-browser.cjs` passed at 320, 390, 844 and 1024 CSS pixels wide.
Chrome decoded all three icon formats on both the local and preview origins.
English and French headers, sign-in and credential recovery were checked with
mocked HTTP. Physical device and installed shortcut behavior remain untested.
