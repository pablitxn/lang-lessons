# French Situations

The five fictional scenarios are original French dialogues with optional Spanish
cues. The learner asks about a train to Lyon, orders breakfast, changes hotel
rooms, invites a friend to a café and reschedules an appointment. Each conversation
has three decisions. The last response reflects the chosen branch.

## Editing the dialogue

The [scene scripts](../../../src/features/situations/scenes.ts) contain the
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

[Speech inventory](audio.json) maps exact authored lines to 34 content-addressed,
mono 24 kHz AAC-LC clips. They were synthesized offline using Piper 1.9.2 with
French medium voices, spelling out numbers, times and prices before synthesis.
The clips were normalized, encoded and checked by ear. New or changed lines
need a new local recording, an updated inventory and another listening check.
The browser loads the selected clip on demand. No model files ship in the app.

To extend a scene, keep the speaker ID from the inventory. Start with a
0.16 s sentence pause and a length scale of 1.05 for the station, 0.98 for
the hotel, 1.03 for the bakery, 1.04 for the café or 1.09 for the salon.
Adjust pauses and speed after listening. Use the same FFmpeg audio settings
to keep playback levels consistent across turns.

```sh
ffmpeg -i line.wav -af 'highpass=f=70,loudnorm=I=-18:LRA=7:TP=-2' \
  -ar 24000 -ac 1 -c:a aac -b:a 64k -movflags +faststart line.m4a
```

- Station and hotel clips use [SIWIS](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/medium/MODEL_CARD).
  J. Yamagishi, P.-E. Honnet, P. Garner and A. Lazaridis (2017),
  [The SIWIS French Speech Synthesis Database](https://doi.org/10.7488/ds/1705),
  University of Edinburgh. The clips use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Bakery, café and phone clips use [UPMC](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/upmc/medium/MODEL_CARD).
  The speech corpora from ISIR, Université Pierre et Marie Curie, are
  [Jessica](https://github.com/marytts/upmc-jessica-data) for the café and
  [Pierre](https://github.com/marytts/upmc-pierre-data) for the two other scenes.
  These clips use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The credits apply to the respective media files. No endorsement is implied.

## Verification

Run `node --import tsx --test tests/situations.test.ts` to traverse the authored
paths and verify assets, snapshots and language guards. Follow the [browser
setup](../../../README.md) to run `node scripts/smoke-situations.cjs 5174`.
It exercises real Chromium rendering, recording and playback with a synthetic
stream, fake dictation events and mock HTTP. It does not validate physical
microphones, speech recognition accuracy or an external voice provider.
