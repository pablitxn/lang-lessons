# French curriculum for Spanish-speaking learners

This pack includes three shared lesson modes and [Situations](situations/README.md),
a French conversation lesson with five everyday settings. It has 100
verbs from all three groups and 162 sentence prompts across nine constructions.
Every construction has two distinct Spanish prompts for each of the nine
grammar/vocabulary pairs. The levels describe relative task complexity within
each construction.

## Pedagogical contract

French verb practice requests **infinitive**, **present for je/j’ without the
pronoun**, and **past participle in masculine singular**. These are French form
categories, not a translation of English base/past/participle. The reference
includes all six present persons, the auxiliary, pronunciation guidance,
Spanish meanings, agreement notes and six contextual tense examples with Spanish
translations. A sentence using an infinitive must be a complete natural
construction, not an infinitive misidentified as a tense. A participle sentence
must include the appropriate finite construction.

The nine sentence constructions are présent, passé composé, imparfait, passé
récent, plus-que-parfait, futur proche, futur simple, futur antérieur and
conditionnel présent. The conditional is named as a
French construction with its own uses; the pack does not equate them mechanically with English form families. The course introduces affirmative clauses,
negation/questions, agreement, pronouns, and subordinate clauses while keeping
vocabulary selection independent. Authored translations are examples, not an
exhaustive whitelist of valid oral answers.

The October 24 expansion added 81 prompts to the original 54. On December 12,
the three newest constructions each gained a second prompt for every difficulty
pair. Learners can now skip to a different prompt even with all filters set.
Existing prompts retain their IDs and order.

| Construction | Original | October | December | Total |
| --- | ---: | ---: | ---: | ---: |
| Présent | 9 | 9 | 0 | 18 |
| Passé composé | 9 | 9 | 0 | 18 |
| Imparfait | 9 | 9 | 0 | 18 |
| Futur proche | 9 | 9 | 0 | 18 |
| Futur simple | 9 | 9 | 0 | 18 |
| Conditionnel présent | 9 | 9 | 0 | 18 |
| Passé récent | 0 | 9 | 9 | 18 |
| Plus-que-parfait | 0 | 9 | 9 | 18 |
| Futur antérieur | 0 | 9 | 9 | 18 |
| **Total** | **54** | **81** | **27** | **162** |

New contrast examples distinguish French present with `depuis` from English
perfect aspect, ongoing past duration with `depuis` + imparfait from completed
anterior events, and future completion from a future event or state. Recent
past uses `venir de` + infinitive; negative contrasts do not misrepresent
`ne vient pas de` as "has not yet." Compound forms include both auxiliaries
and explicit agreement examples. Temporal anchors appear in the visible
Spanish prompts.

The 252 French answers include multiple formulations for every question,
including inversion and `est-ce que` where appropriate. Alternatives also cover
gender agreement when Spanish leaves gender open, and the rectified spellings
`connaitre`, `connaitrai` and `plait`. Written comparison still checks other accents.

The [sentence glossary](sentence-glossary.json) contains original Spanish
glosses for the French words used in these answers. When adding an answer,
include any new forms in lowercase with curly apostrophes. Keep elisions
and hyphenated inversions together.

The [sentence dictionary](sentence-dictionary.json) groups these words by
lemma. Each entry supplies a French `kind`, an optional `plural`, any
additional surface `forms` and an ordered list of `senses`. Each sense has a
French `definition`, an original French `example` and its natural `spanish`
translation. Use `domain` to distinguish a specialized meaning. Keep examples
distinct from exercise solutions. The French reading catalog includes each
lemma and example. The sentence feedback tests check lookup coverage and
the content of the entries. Context-specific guidance belongs in
`src/features/sentences/french-glossary.ts`.

Each prompt ID also has a [French hint](sentence-hints.json) for the
**Un indice** button. Keep it short enough to read aloud and help the learner reason about
the meaning without revealing the answer or naming the construction. The
Spanish hint seeds remain separate editorial material.

Sentence practice remains broader than the fixed verb-form inventory. Literary
passé simple/passé antérieur and subjunctive paradigms are outside this everyday
practice expansion. The six existing reference examples per verb remain intact.

## Verb inventory

The original 25 verbs are être, avoir, aller, faire, dire, pouvoir, vouloir, devoir,
savoir, voir, venir, tenir, prendre, mettre, lire, écrire, boire, ouvrir, offrir,
courir, partir, sortir, dormir, recevoir and connaître. The rectified spelling
connaitre is also accepted in the infinitive field. Sortir explicitly teaches
être for intransitive movement and avoir for taking an object out. Être itself
uses avoir in the passé composé.

The December 27 expansion adds apprendre, comprendre, répondre, attendre,
entendre, suivre, vivre, croire, sentir, revenir, devenir, rendre, vendre,
servir, perdre, plaire, valoir, construire, battre, mordre, fondre, éteindre,
couvrir, atteindre and reprendre.

The next 50 verbs are parler, aimer, manger, acheter, chercher, trouver,
demander, donner, regarder, écouter, jouer, travailler, étudier, marcher,
porter, apporter, préparer, couper, dessiner, commencer, fermer, arriver,
rester, appeler, envoyer, choisir, finir, réussir, remplir, grandir, réfléchir,
rougir, nourrir, bâtir, applaudir, conduire, rire, sourire, parcourir, rejoindre,
enseigner, reconnaître, découvrir, souffrir, craindre, permettre, promettre,
surprendre, montrer and payer. These include the spelling changes in
nous mangeons and nous commençons, and the alternative forms paie and paye.

Both verb modes draw from the full set.
Existing verb IDs, order and photographs are preserved for saved exercises.
Each new verb adds six translated examples to Resources. Searching for
`je suis` there returns both être and suivre. Sentence lookup leaves the
isolated form ambiguous. IPA and Spanish sound guides are teaching aids and
cannot establish pronunciation correctness without audio.

## Source and authorship record

The exercises, Spanish explanations, sound guides and translations were authored
for Lang Lessons. They are not copied dictionary example quotations. French meanings and infinitive IPA were cross-checked against the corresponding
French Wiktionnaire entries. The authored paradigms and examples also received
an independent curriculum review. The first 25 entries were retrieved on
2026-10-24 and the remaining 75 on 2026-12-27. These additions were checked against
the corresponding Wiktionnaire conjugation tables for present forms, past
participles, IPA and future stems. Each record retains its own retrieval date.
The pinned URLs, selected source excerpts and content hashes are in
[`french.snapshot.json`](../../src/features/verbs/dictionary/french.snapshot.json).
Raw external pages, audio and third-party photographs from those pages are not
redistributed.

Grammar reference checks include the Office québécois de la langue française:

- [Être conjugation](https://vitrinelinguistique.oqlf.gouv.qc.ca/24656/la-grammaire/le-verbe/conjugaison/conjugaison-du-verbe-etre)
- [Avoir conjugation](https://vitrinelinguistique.oqlf.gouv.qc.ca/24657/la-grammaire/le-verbe/conjugaison/conjugaison-du-verbe-avoir)
- [Passé composé](https://vitrinelinguistique.oqlf.gouv.qc.ca/24218/la-grammaire/le-verbe/temps-grammaticaux/passe/generalites-sur-le-passe-compose)
- [Participle agreement with être](https://vitrinelinguistique.oqlf.gouv.qc.ca/21547/la-grammaire/le-verbe/accord-du-participe-passe/avec-lauxiliaire-etre/accord-du-participe-passe-employe-avec-lauxiliaire-etre)
- [Simple and compound forms](https://vitrinelinguistique.oqlf.gouv.qc.ca/24658/la-grammaire/le-verbe/temps-grammaticaux/temps-simples-et-temps-composes)

Additional construction references checked on 2026-10-24 for the expansion:

- [University of Texas at Austin: recent past](https://www.laits.utexas.edu/tex/gr/tap1.html), including the distinction between present and imperfect `venir de`.
- [University of Texas at Austin: plus-que-parfait](https://laits.utexas.edu/tex/gr/tap9.html), including auxiliary formation, anteriority and the different treatment of ongoing duration with `depuis`.
- [Office québécois de la langue française: futur antérieur](https://vitrinelinguistique.oqlf.gouv.qc.ca/24129/la-grammaire/le-verbe/temps-grammaticaux/futur/le-futur-anterieur), for completion by a future point or before another future event.
- [University of Texas at Austin: passé composé versus imparfait](https://www.laits.utexas.edu/tex/gr/tap8.html), for completed events versus narrative background.

These sources support the grammar design. The new Spanish prompts, French
translations and explanations are original teaching material, not reproduced
source exercises; source checks do not establish live assessment quality.

The dictionary's selected definitions are Spanish adaptations of Wiktionnaire
under CC BY-SA 4.0. Each original course example has separate attribution in the
adapter, so it is never presented as a Wiktionnaire quotation. Definitions are
not exhaustive. The original English snapshot is unchanged.

## Verb photograph reuse

[`asset-ledger.json`](asset-ledger.json) maps every French verb to three distinct
real local photographs already reviewed and shipped with English. The 300
mappings reuse 72 files. Each mapping preserves the source
asset ID, exact file bytes, source/download/license URLs, creator, attribution,
original review date and transformations. No generated image, stock subscription,
new photo download or external runtime request is introduced. Reused files stay
at their original paths; French context and selection are independent.

Each mapping preserves its Spanish context and accessible description.
The `tooltip_fr` field supplies the visible French clue and the exact text of
its optional reading. Keep this clue specific to the photograph and verb.
Abstract states and actions absent from a still photograph are explicitly marked
as contextual. For example, vouloir describes an imagined desire, offrir uses
flowers with an explicit gift context, and boire identifies a visible drink
without claiming the photograph captures swallowing. The mapping review used retained photograph descriptions and independent
inspection of selected local images; this does not claim a new source
license audit or independent learner comprehension study. The screenshot/browser
acceptance receipt separately records current rendering evidence.

Run `node --import tsx --test tests/french-content.test.ts` for inventory,
paradigms, complete difficulty coverage, source hashes, photograph byte integrity,
language separation and dictionary attribution. Run the repository's integrated
checks and French browser smoke for actual rendering and navigation. These tests
make no real provider or microphone claim.
