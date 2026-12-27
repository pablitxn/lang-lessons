# French Situations

The five fictional scenarios are original French dialogues with optional Spanish
cues. The learner asks about a train to Lyon, orders breakfast, changes hotel
rooms, invites a friend to a café and reschedules an appointment. Each conversation
has three decisions. The last response reflects the chosen branch.

## Editing the dialogue

The [scene scripts](../../../src/content/situation-scenes.ts) contain the
missions, turn-specific prompts, intent patterns, example phrases and teaching
notes. [Dialogue handling](../../../src/features/situations/dialogue.ts) normalizes
common French time expressions and handles requests to repeat, partial orders and
clarifications. A match selects an authored branch. Unrecognized language can be
rephrased or mapped to an example by the learner. Corrections are instructional
examples, without automated pronunciation assessment.

Only the [branch IDs](../../../src/content/situation-choices.ts), replay status,
pending follow-up ID, active scene and unfinished typed replies can be stored
in a scoped IndexedDB snapshot. Keep IDs stable or migrate the snapshot when changing the curriculum.
Speech recognition text, including edits, stays transient. Recordings use a
temporary object URL and never enter a snapshot or network request. An optional
browser dictation service may process speech off-device.

## Photos and speech

[Photo ledger](asset-ledger.json) records the source item, creator, review,
license, Spanish context, French alternative text and byte hash for each local
Pexels photograph and its 240 px thumbnail. The selector loads small local
images at low priority. A photo depicts the setting. The pictured people do not
represent the fictional characters. No generative photo edits were used.
The small profile avatars use the app's existing credited collection.

The [line inventory](../../../src/content/situation-lines.ts) enumerates the
34 authored lines, including follow-up questions and alternate endings.
The player sends the current session ID, an authored line ID and an optional
voice override when the learner taps **Écouter** or submits a spoken turn.
Each new generation starts a GPT-Live 1.2 WebSocket session. By default,
Brise voices the station, hotel and café. Sillage voices the bakery and hair salon.
Learners can change this in **Préférences → Voix**. No prerecorded speech ships
with the app. A failed request leaves the French text available.

The [broker](../../../server/situation-voice.ts) expands numbers, prices and
times into French, confirms the model, voice and format, and checks transcript
fragments against the selected line. It streams mono 24 kHz PCM to the browser
without persistent storage. The player can repeat the last completed line
in memory while the session and voice still match.
New branches should keep their line IDs aligned across the
server and client. Extend the spoken number map when introducing new values.
Check every path with the offline tests. A real listening check requires
explicit authorization for paid inference.

## Verification

Run `node --import tsx --test tests/situations.test.ts tests/situation-voice.test.ts` to traverse the authored
paths and verify assets, snapshots and language guards. Follow the [browser
setup](../../../README.md) to run `node scripts/smoke-situations.cjs 5174`.
It exercises real Chromium rendering, recording and playback with a synthetic
stream, fake dictation events and mock HTTP. It does not validate physical
microphones, speech recognition accuracy or an external voice provider.
