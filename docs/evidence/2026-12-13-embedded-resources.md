# Embedded resources, 2026-12-13

Local integration on `codex/refine-practice-ui`, base and HEAD
`4fe09c33574d338339c92d9b163d60c32934e721`. Validation includes the
existing uncommitted catalog, UI, curriculum and application changes.
No publication, deployment, Atlas edit or change to the assessment contracts.

## Scope

The catalog's Reference modal becomes Resources in English and Recursos in
French. The original guide is accessible from the comparison table. The
reader under `src/app/resources` loads content from `src/content/resources`
only when opened. Index selection, search, history, scroll positions and
self-check selections remain inside that dialog. No grade, provider request,
URL change or new persisted data results from reading or answering a quiz.
The separate exercise reference helpers keep their original disclosure rules.

| Course | Construction guides | Verb entries | Glossary entries |
| --- | ---: | ---: | ---: |
| English | 13 | 25 | 14 |
| French | 9 | 25 | 14 |

The 22 scenes use distinct photographs from the existing
[reviewed ledger](../../content/en-wp-03/asset-ledger.json). Captions describe
an imagined context for each scene. A timeline describes that example and
does not prescribe a single interpretation of a construction. The verb
entries reuse curriculum forms, sound guides and examples.

## Editorial references

The new examples, Spanish explanations and quizzes are original. English
cross-checks included the British Council on
[question forms](https://learnenglish.britishcouncil.org/free-resources/grammar/a1-a2/question-forms),
[present perfect forms](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/present-perfect-simple-continuous),
[past perfect](https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/past-perfect)
and [future forms](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/future-forms-will-be-going-present-continuous).
French checks included the University of Texas at Austin on
[past narration](https://www.laits.utexas.edu/tex/gr/tap8.html),
[duration](https://www.laits.utexas.edu/tex/gr/prep1.html),
[the conditional](https://www.laits.utexas.edu/tex/gr/tac1.html)
and the OQLF on [futur antérieur](https://vitrinelinguistique.oqlf.gouv.qc.ca/24129/la-grammaire/le-verbe/temps-grammaticaux/futur/le-futur-anterieur).
The checks do not establish independent teacher approval.

## Verification

- An isolated offline `npm ci` used the project lockfile and local cache to
  avoid replacing dependencies beneath the active development server.
  `npm run check` in the working tree passed 633 Node tests with 99
  conditional skips, 29 Python tests, content integrity, TypeScript and Vite.
  The first sandboxed run could not open test servers on loopback.
- The Browser plugin was unavailable. The supplied Playwright helper ran
  Chrome against the development server and compiled preview with mocked
  accounts and transport. `scripts/smoke-resources.cjs` and
  `scripts/smoke-browser.cjs` passed on the compiled build at 320×640,
  390×844, 844×390 and 1024×768. Coverage included both themes, text at
  200%, diagrams, examples, internal links, the comparison table, search,
  history branching, scroll restoration, transient answers, focus and Escape.
- A separate development rendering pass visited all 100 entries at 1366×920
  in English and 1024×768 in French, decoded the photographs, checked titles
  and horizontal fit, and found no console errors or external requests.
  The resource checks recorded no lesson entry, voice startup or media access.

No physical-device, live provider or real microphone validation.
