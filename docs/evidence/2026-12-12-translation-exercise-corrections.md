# Translation and exercise corrections, 2026-12-12

Local integration on `codex/refine-practice-ui` at base and HEAD
`4fe09c33574d338339c92d9b163d60c32934e721`. The working tree includes
concurrent interface and loading changes. This receipt covers local changes
only. There is no new commit, published branch, merge or deployment.

## Curriculum

| Bank | Prompts | Example translations | Tense and difficulty combinations | Minimum distinct prompts |
| --- | ---: | ---: | ---: | ---: |
| English | 231 | 376 | 117 | 2 |
| French | 162 | 247 | 81 | 2 |

The original 285 prompts keep their identifiers, wording, difficulty and
377 ordered translations with their original tenses. The 108 additional
prompts cover the former single-prompt filters. All 30 reviewed variants
match locally, including 21 in English and nine in French. Checks compare
the matched tense, subject agreement and negative controls. The English
guide covers subject questions. Four coordinated prompts now identify the
action to analyze before the learner chooses a tense.

The French photo lookup uses verb ID and source path across all 75 records.
Local photos and their credits remain in place. The French present of
*pouvoir* accepts *peux* and formal *puis*. The participle field requests
masculine singular. Sound guides omit literal answers. Completed French
verbs expose conjugation and usage notes.

## Behavior and integration

- `src/features/sentences/` handles inherited property names, restored drafts,
  explicit retries, local punctuation cues and contextual dictionary uses.
  French subject-first questions require the question mark. The cue does
  not request tutor review. Other unlisted answers remain uncertain with
  help off. Explicitly consulting other dictionary senses sends the word
  and exercise identifiers without the draft.
- `src/content/tense-focus.ts` and `server/sentence-hints.ts` share the
  requested action for written review. The portal menu closes when the
  center of its trigger leaves the visible exercise panel.
- `src/features/verbs/` preserves photo rotation after restore. Revisiting
  a draft restores local feedback without reporting the result twice.
  Navigation settles pending spelling on the original attempt and ignores
  late replies. Historical results remain in the journal.
- `src/app/`, profile preferences and mobile controls use Spanish labels
  for French lessons, voice availability, settings and navigation. The help
  preference explains when a translation goes to the tutor.

## Validation and handoff

An isolated workspace copy used `npm ci --offline` with a populated local
cache. `npm run check` passed 600 Node tests and 29 Python tests, TypeScript
and the Vite build. The default Node run skipped 95 conditional tests.
Eight optional tests passed separately with the documented Chrome helper
and the sentence review, sentence tools, written recovery, sentences,
verbs, UX and P5 browser flags enabled. `git diff --check` passed.

The following counts are successful scenario records across local runs
during integration. The French and preferences checks were repeated after
the final localization changes.

| Command using a local port | Successful records |
| --- | ---: |
| `node scripts/smoke-browser.cjs 46182` | 4 |
| `node scripts/smoke-practice.cjs 46182` | 13 |
| `node scripts/smoke-past-tenses.cjs 46182` | 51 |
| `node scripts/smoke-written-sentences.cjs 46182` | 12 |
| `node scripts/smoke-french.cjs 46182` | 4 |
| `node scripts/smoke-tense-expansion.cjs 46182` | 4 |
| `node scripts/smoke-preferences-layout.cjs 46182` | 4 |
| `node scripts/smoke-session-continuity.cjs 46183` | 8 |
| `node scripts/smoke-voice-start-failures.cjs 46183` | 16 |

Port 46182 served the production build. Port 46183 served Vite source
modules for the IndexedDB checks. Chrome rendered the exercises and used
real browser storage. Account, tutor, dictionary network responses, audio
and WebRTC were simulated. Mobile evidence uses emulated viewports.
No live provider, paid inference, physical microphone, device or production
database was used. Contextual dictionary rules cover selected expressions.
Other meanings remain available by explicit lookup.

Atlas intake for the coordinator covers the curriculum counts, saved-draft
compatibility, local review behavior and browser evidence above. No shared
Atlas files, runtime configuration or migrations changed.
