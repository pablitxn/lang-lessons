# French parity contract

Base source: `6347dd4c08ff487d0933dc7c06da9139c7f9fddd`. The October 24 request
adds French to Lang Lessons with Spanish as the base teaching language. It
preserves the existing English curriculum, data and provider-evidence boundaries.

The selected course controls the learner interface. French uses French navigation,
preferences, exercise controls, accessible labels, document title and status messages.
Spanish remains the source language for translation exercises, explanations,
pronunciation guides and coaching. Switching back restores the English interface.

| Existing capability | French implementation |
| --- | --- |
| Picture and visible-word verb practice | Separate 100-verb curriculum with infinitive, present je/j’ without the pronoun and masculine singular past participle |
| Real photographs, expansion, preload and history | Reviewed local photograph reuse with French contextual cues and provenance |
| Typed form checks and sound help | Accent-sensitive NFC comparison, IPA and Spanish pronunciation guidance |
| Oral meaning, pronunciation and original sentences | French-specific rubric, independent audio evidence, stale-attempt rejection |
| Reference and completion dictionary | Full present conjugation, auxiliary/agreement notes, attributed French entries |
| Sentence translation, tense and explanation | Nine French constructions, Spanish prompts, all nine difficulty pairs per construction |
| Written hints and tutor | Spanish coaching, canonical session language and no-answer-leak policy |
| Personal verb levels | Per-student self-assessment in resource articles and the full verb table, with level filters in Progrès and Ressources |
| Account preferences | Persistent learningLanguage, legacy English default and field-level offline merging |
| Drafts, photos and progress | Canonical account + mode + language sessions; existing IndexedDB scope retained |
| Professor views and feedback | Language attribution on sessions/results and Spanish French feedback |

## French role play

The fourth French tab, [Situations](../content/fr/situations/README.md), is
guided conversational practice. The shared English inventory stays at three
lessons. The router waits for the account language before following a direct
link. The `2026-12-26-french-situations` migration introduced the mode for
French. The `2026-12-29-portuguese` migration extends it to [Brazilian
Portuguese](../content/pt/README.md). Each course keeps its own session,
dialogue, spoken lines and saved state.

The lesson shares authenticated entry, draft flushing, account-scoped recovery
and the main navigation guard. Local authored choices track the scene and step.
They do not grant graded evidence or a live tutor segment. **Parler** offers
browser dictation or local recording with explicit self-review. Both are opt-in
per turn. The speech controller stops on interruption, visibility loss, scene
change, preferences, exit and unmount. An unanswered permission request that
succeeds later releases its tracks immediately.

## Compatibility and lifecycle

The additive `2026-10-24-learning-language` migration adds a constrained language
column and an index. Existing rows default to `en`; no historical progress is
rewritten. English operation fingerprints remain valid. Language joins selection,
replay verification and outstanding-call checks. There remains one current
practice pointer per account. Switching languages must use the root save/exit
guard before mounting another canonical session. A synced preference cannot
reinterpret a mounted exercise.

French content identifiers start with `fr-`; obligation identifiers use
`infinitive` and `present` instead of English `base` and `past`. The shared
`participle` obligation remains scoped to its canonical session. Snapshot parsing
requires the exact corresponding form keys; feature restoration verifies content
and photograph membership. Text feedback never certifies oral pronunciation.

Once French sessions exist, a runtime without language partitioning is not a safe
rollback target: it could select them as English. Prefer a forward fix or a
reviewed language-aware rollback; do not delete or relabel learner history.

## Verification

Run `npm run check` for behavior, content, type and production build checks.
Run `node scripts/smoke-french.cjs 5174`, `node scripts/smoke-verb-levels.cjs 5174`
and `node scripts/smoke-situations.cjs 5174`
against a running development app with the supplied Playwright/Chrome tooling.
The browser helpers exercise actual rendering with simulated authenticated
service responses and no provider allocation. Real SQL
integration tests use an explicitly disposable PostgreSQL database through
`P2_DISPOSABLE_DATABASE_URL`; production data must never be their target.

Real microphone/provider quality and physical-device pronunciation calibration
are separate from simulated transport and browser rendering. Publication and
runtime acceptance require their own exact revision/image receipts.
