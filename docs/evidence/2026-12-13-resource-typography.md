# Resource typography and course checks, 2026-12-13

Follow-up to [embedded resources](2026-12-13-embedded-resources.md). Local
integration on `codex/refine-practice-ui` at `4fe09c33574d338339c92d9b163d60c32934e721`
with concurrent working tree changes, including the local application fonts.
No commit, publication, deployment or Atlas changes.

## Reader

The reader reuses the application's local DM Sans and Fraunces files.
Single asterisks in Spanish explanations delimit target language fragments.
React renders them as italic text with an explicit language. The author
selects the focus within each scene and contrast. Only the differing words
in the fixed correction pairs use insertion and deletion styles.
IPA transcriptions use a dedicated system font stack because the Latin
subsets do not cover all phonetic characters.

The tense examples in verb entries now show 98 new Spanish translations for
English and 150 from the existing French curriculum notes. Search accepts
translated tense names, verb meanings, authored forms, conjugations with
pronouns, examples and their translations. These changes are local to
Resources and leave practice acceptance rules unchanged.

## Verification

- An isolated offline `npm ci` and `npm run check` passed with 643 Node tests,
  99 conditional skips, 29 Python tests, content integrity, TypeScript and Vite.
  A subsequent CSS fix kept hidden accessibility labels inside the article's
  scroll area. The build and browser checks passed again with the fix.
- The Browser plugin was unavailable. The repository Playwright helper used
  Chrome with simulated authenticated requests. `scripts/smoke-resources.cjs`
  passed on the compiled preview at 320×640, 390×844, 844×390 and 1024×768.
  Checks covered both course switches, light and dark themes, enlarged text,
  history, the fixed toolbar, quiz state, search and markup.
- A separate compiled rendering pass visited all 52 English and 48 French
  entries. It found 150 IPA spans and 248 translated verb examples, with no
  overflow, exposed emphasis delimiters, console errors or external requests.
  Chrome reported Fraunces for the sampled headings, examples and italics,
  DM Sans for body text and Arial for IPA samples on this Mac.
- `scripts/smoke-french.cjs 5174` passed during development, covering both
  courses across all three modes, draft and photo restoration, the nine French
  tense filters, accent checks and simulated call transitions.

System fallback fonts may differ on other devices. No physical-device,
live-provider or independent language-teacher verification.
