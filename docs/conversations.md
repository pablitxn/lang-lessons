# Conversation practice

The catalog opens a lazy workshop in the existing lesson dialog. It leaves
the current written session, route, call lease and graded evidence alone.
No account migration is needed. The workshop loads on demand. Only the
story activity imports the English photograph ledger. All three courses use
the same reviewed scene photos and Spanish nonvisual descriptions.

The activity index, practice and review share one dialog. Going back
discards the open attempt, keeps the selected level and restores focus to
the activity. Closing the dialog returns focus to the catalog. In Portuguese,
each level also links to [Entrelinhas](../content/pt/README.md#entrelinhas).
It loads its drills and local audio on selection and keeps its own progress.

## Curriculum

[Course assembly](../src/content/conversations/index.ts) joins three typed
sets of four activities. Each course has ten intermediate, eight advanced
and twelve very advanced topics. A topic contains an authored mission,
speaker turns, optional opening, Spanish hint, example in the study language
and Spanish reflection. Choose stable, unique episode IDs within each
course. Add spoken numbers as words so the Live caption check can compare
them with the authorized script.

- A story highlights one of three ledger photos per turn. Select a photo
  to see the uncropped image. Select it again or advance to the next turn
  to restore the three photos. Both listening
  dialogues can play in sequence with their transcripts hidden.
- A forbidden-word round matches complete, accent-insensitive tokens.
  Two distinct clue groups let the guided partner guess. The vocabulary
  list is finite. A different description is never marked incorrect.
- The one-minute timer starts on demand. Recording uses the browser encoder,
  starts the countdown on recorder readiness and can be replayed locally.
- Debate switches sides. The register activity compares four renderings of
  one intention. Mysteries introduce contradictory testimony and ask how
  to test an explanation. Negotiations reveal a constraint gradually.
- At the dinner table three recurring characters take turns. The podcast
  has six topics. Subtext has two possible intentions for the same opening.
  Replaying it switches intentions. In a plot twist a new character or
  fact changes the social stakes after the first response.

Guided dialogue follows the authored order, including for unexpected
learner answers. An optional text model can respond to the learner in eight
activities. It follows the character and scene plan, with up to 24 turns
in very advanced conversations. A learner can finish these early. Guided
mode, scene changes and retries require no provider authorization.

## Coaching and replay

Story improvisation includes a short Spanish tip. In debates, mysteries and
negotiations that tip stays folded between turns. Very advanced replies have
no tip field. An optional hint is available at every level. The local review
shows an authored example, a reflection prompt and, for selected expressions,
a register contrast grounded in a literal excerpt. These are suggestions.
The review can rewind to any learner turn, retaining the preceding exchange
and returning that answer to the editor. Later turns and model advice are
discarded. A recording alone has no text to review remotely.

The optional authenticated `POST /api/realtime/conversation` route checks
the existing provider opt-in, origin, content type, size, student practice
access and absence of an outstanding call. It resolves the course, episode,
variant, first prompt, character and optional returning topic on the server.
Further turns are untrusted conversational context. The broker supplies
only the existing server-side hint model and key, requests structured
output with storage disabled and sends no account identifier or recording.
It limits requests to one in flight per student, four in total and 30 starts
per minute per process. The provider deadline is 20 seconds. Editing,
changing modes, rewinding, replacing a topic or closing the dialog cancels
pending work. There are no automatic retries.

The broker and client both check the output shape and lengths. A review
must quote an exact excerpt of a learner answer. This prevents invented
quotations but cannot establish that the model's coaching is correct.
The browser renders plain text. No response creates progress or speech
evidence. The application does not store transcripts or recordings.
Provider and browser service retention policies are separate.

## Audio and progress

The device player filters out remote and wrong-language system voices.
Characters can sound alike if the device has few local voices. Voice mode
uses automatic local playback and one explicitly initiated dictation at a
time. Ordinary dictation fills the editor. Browser recognition support and
online processing depend on the browser. Recording, switching activities
and page visibility changes stop competing audio. Explicit playback of an
authored line follows voice settings, using the existing authenticated
reading index and GPT-Live when configured. A multi-line selection may
request one paid reading per line. Generated text never enters that index.

The optional browser key `lang-lessons.conversations.v1:<course>:<account>`
stores only validated practice marks and at most one chosen topic ID and
companion. That friend can refer to the topic in another very advanced
episode. The learner can remove it from the level chooser. No personal
opinion is inferred from this choice. Storage failure leaves temporary
practice available. These self-reports do not change the main progress
ledger or transfer across devices.

## Verification

Run `npm run check` and the [browser helpers](../README.md#browser-verification).
`node scripts/smoke-conversations.cjs 5174` exercises all three courses,
the guided paths, mock provider and speech boundaries, and browser media
recording with synthetic input. Set `EVIDENCE_DIR` to an external directory
to capture screenshots. Add `FULL_MINUTE=1` to check the recorder's automatic
stop in real time. No live model or physical microphone is required.
`node scripts/smoke-entrelinhas.cjs 5174` checks the Portuguese navigation,
on-demand audio, playback, recording and cleanup when leaving a drill.
