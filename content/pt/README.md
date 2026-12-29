# Brazilian Portuguese for Spanish speakers

Select **Portugués (Brasil)** in the English interface or **Portugais (Brésil)**
in French. The course uses Portuguese navigation, local hints, readings and
dialogue. The source language for translation, pronunciation guidance,
grammar explanations and feedback is Spanish.

The account key is `pt`. Browser language tags, local reading and dictation
use `pt-BR`. This course requires the
[Portuguese session migration](../../server/data/migrations/portuguese.sql)
on account-backed installations. The migration extends language and mode
checks while retaining all existing sessions. Use the normal migration
runner before enabling a new build on an existing database.

## Verb practice

**Imagens** asks for the infinitive, first-person singular present without
*eu* and participle. **Verbos** gives the infinitive and asks for the other
two forms. Both use the same deck, pronunciation references, history
controls, optional tutor and original sentence practice.

[The 110 verb cards](verbs.json) include Spanish meanings, a Portuguese
definition, six present rows, notes, IPA and Spanish sound guidance for
each requested form. The 13 translated examples per verb provide 1,430
contexts. The infinitive practice example uses a plan with *ir*, the
present uses *eu* and the participle uses a compound past. The full table
includes less frequent persons. *Você* and *a gente* use a third-person
singular verb and *vocês* takes a plural verb.

[The comparison index](french-parity.json) links the 100 French source
verbs to Portuguese exercises by meaning. A French exercise may have several
counterparts, as with *être* and *estar* or *ser*. The index is for coverage
tests. The Portuguese deck has its own IDs, ratings and spelling keys.
**Progresso → Meus verbos** shows personal levels. **Recursos → Verbos**
opens individual cards and the full filterable table.

[The photo map](asset-ledger.json) has three different local photographs
per verb. Its 330 associations refer to 75 files in the
[canonical Pexels ledger](../en-wp-03/asset-ledger.json). Each association
inherits its source URL, photographer, license, local checksum and nonvisual
cue. It adds a Spanish context and a Portuguese hint. An ambiguous image
may have distinct teaching contexts. The current photo remains stable across
hints, history and draft restoration. New photographs must follow the
[asset review process](../en-wp-03/ASSETS.md).

## Sentence practice

**Frases** has 396 distinct Spanish prompts and 1,350 authored answers.
All 162 Spanish prompts from [French](../fr/sentences.json) retain their
grammar and vocabulary levels. The 234 additional tasks include everyday
Brazilian expressions, progressive forms, conditionals and the subjunctive.
Each level pair combines one grammar level and one vocabulary level, both
from 1 through 3. Difficulty is relative to each construction.

| Primary construction | French source | Additional | Total |
| --- | ---: | ---: | ---: |
| Presente do indicativo | 18 | 18 | 36 |
| Presente progressivo | 0 | 18 | 18 |
| Pretérito perfeito | 18 | 18 | 36 |
| Pretérito imperfeito | 18 | 18 | 36 |
| Passado recente | 18 | 18 | 36 |
| Mais-que-perfeito composto | 18 | 18 | 36 |
| Futuro com ir | 18 | 18 | 36 |
| Futuro do presente | 18 | 18 | 36 |
| Futuro do presente composto | 18 | 18 | 36 |
| Futuro do pretérito | 18 | 18 | 36 |
| Presente do subjuntivo | 0 | 18 | 18 |
| Imperfeito do subjuntivo | 0 | 18 | 18 |
| Futuro do subjuntivo | 0 | 18 | 18 |
| **Total** | **162** | **234** | **396** |

The table counts each prompt once. The filter considers every accepted
construction. Answering *Queria um café, por favor* selects the imperfect,
while *Gostaria de um café, por favor* selects the conditional. Hints name
the relevant action when a sentence has several clauses. The tutor and
written reviewer can consider natural paraphrases beyond the reference set.
The local checker accepts Unicode normalization, preserves accent contrasts
and prompts for a missing final question mark.

- [Sentences](sentences.json) contain the Spanish source, independent levels,
  Portuguese alternatives and the Spanish explanation of each construction.
- [Hints](sentence-hints.json) use the same stable IDs. Include the action
  to identify in Spanish when tense choice could be ambiguous.
- [Glosses](sentence-glossary.json) and [word entries](sentence-dictionary.json)
  cover all 1,107 distinct written word forms used in answers. Definitions
  and examples are in Portuguese. The examples include Spanish translations.
  [Context rules](../../src/features/sentences/portuguese-glossary.ts) handle
  expressions and selected occurrences such as *quando o vir* and *vai vir*.
  Lookup stays local even when a learner types an unfamiliar word.
- [Grammar articles](../../src/content/resources/portuguese.ts) include
  diagrams, examples, contrasting constructions, corrections and self-checks.
  [The 24 glossary articles](../../src/content/resources/portuguese-terms.ts)
  and all 110 verb entries support local search and navigation.

## Guided conversations

**Situações** has five [original dialogues](../../src/content/situation-scenes-pt.ts).
Buy a train ticket within a time and price limit, order breakfast and choose
a replacement pastry, change a noisy hotel room, arrange coffee with a friend
and reschedule a haircut. The five scenes share the stable decision IDs of
the French course. There are 14 complete paths and six clarification prompts.
The Portuguese [dialogue rules](../../src/features/situations/portuguese-dialogue.ts)
interpret Brazilian times, amounts and common replies. The
[scene photos](../fr/situations/asset-ledger.json) retain their original
credits and locations.

Typed drafts, choices and pending clarification IDs belong to the authenticated
session and course. Dictation is optional and may use a browser service.
Recordings and dictated replies stay out of progress snapshots. Local replay
and self-review do not grade pronunciation. The 36 partner lines have
course-specific IDs. Playback requires an explicit action and a matching
active session.

## Voice and editorial scope

Device reading requires a local Brazilian voice. Account voice choices apply
to the tutor, authored readings and partner lines. Optional live reading
uses an allowlist of course text keyed by language. The learner's own writing
and its correction use device reading. A transcript alone cannot satisfy a
pronunciation requirement. Portuguese form, meaning and explanation guidance
lives in the [assessment rubric](../../src/voice/portuguese-rubric.ts).

The examples, teaching notes and word definitions are original course
material. IPA and sound guides give one Brazilian reference pronunciation.
Regional variation is expected. Reference checks included
[CECIERJ grammar materials](https://cejarj.cecierj.edu.br/ava_arquivos/material_impresso/lingua_portuguesa/ceja_lingua_portuguesa_unidade_5.pdf#page=15),
[Português para estrangeiros](https://faculdadeplus.edu.br/site/wp-content/uploads/2020/04/portuguc3aas-para-estrangeiros-iniciante-versc3a3o-2015.pdf#page=57),
[forms of ver](https://www.conjugacao.com.br/verbo-ver/),
[Bechara on vowel changes in conjugations](https://biblioteca.faculdadeunimed.edu.br/phl84/pdf2/Modernagramaticaportuguesa.pdf#page=200),
[a study of Brazilian mid vowels](https://periodicos.ufpel.edu.br/index.php/rle/article/download/29686/21698#page=11),
[Baticum, on spoken contrasts](https://kuscholarworks.ku.edu/bitstream/1808/10531/5/Baticum_Blocos.pdf#page=144) and
[Brazilian Portuguese pronunciation data](https://users.castle.unc.edu/~jlsmith/ling523/datasets/brazilian-portuguese.pdf#page=1).
No reference recordings are bundled.

## Editing and verification

Keep existing IDs stable. When adding an answer, check the matched tense,
Spanish explanation, word forms, hint and phrase context. Adding a verb
also requires all three photos, present forms, examples and sound guides.
Regenerate the per-card source hashes from the repository root after
reviewing changes to `verbs.json`.

```sh
node --input-type=module <<'JS'
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const { verbs } = JSON.parse(readFileSync('content/pt/verbs.json', 'utf8'));
const hashes = Object.fromEntries(verbs.map(verb => [
  verb.id, createHash('sha256').update(JSON.stringify(verb)).digest('hex'),
]));
writeFileSync('content/pt/dictionary-hashes.json', JSON.stringify(hashes, null, 2) + '\n');
JS
```

Run `npm run check` and the [browser helpers](../../README.md#browser-verification).
`node scripts/smoke-portuguese.cjs 5174 4174` exercises both builds with
simulated account, writing, media and tutor transport. The voice preferences
and read-aloud helpers cover playback separately. Database integration uses
`P2_DISPOSABLE_DATABASE_URL` against an isolated test database. Browser
rendering, persistence, real-device recording and paid provider quality
require distinct evidence.
