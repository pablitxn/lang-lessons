# Compact preference labels

The follow-up to #52 was checked on `codex/compact-preference-labels-20261231`
against `a4a4513b1017330a6a306f15cb0ecc2d5049349d`.
The change gives the English sidebar eight more CSS pixels at widths up to
370 pixels. French and Portuguese keep their existing widths.

```sh
git diff --binary --full-index a4a4513b1017330a6a306f15cb0ecc2d5049349d HEAD -- scripts/smoke-preferences-layout.cjs src/app/preferences.css | shasum -a 256
# 0eef045daf83ecb32bc66916bc0d6ce660e8f0316846885e03b81f6dd55d407c
```

The new check waits for fonts and measures real text fragments. It failed on
the previous preview when “Appearance” wrapped at 320 pixels. It passed on
the updated build with `node scripts/smoke-preferences-layout.cjs 4287`.
Separate Chromium and WebKit measurements across 17 widths from 280 to
1280 pixels found no broken words or horizontal content overflow in English,
Portuguese or French at standard text size. Multiword labels can still wrap.

`npm run check` passed, including 1,012 Node tests with 119 conditional skips,
29 Python tests and the production build. The motion helper passed on the
development and preview servers in both browsers, with normal and reduced
motion. Browser accounts and voice services used fixtures. No physical
device or paid provider was involved. No Atlas contract changed.
