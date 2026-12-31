# Lang Lessons

Lang Lessons teaches English, French and Brazilian Portuguese to Spanish speakers.
All courses have picture-based verb practice, visible-word verb practice and
sentence translation. All three have [conversation practice](#conversation-practice)
at intermediate, advanced and very advanced levels. French and Portuguese also offer guided conversations
in **Situations** and **Situações**.
Authenticated students see lesson cards. Selecting a lesson opens written practice
without starting audio. The tutor starts only after an explicit Start action. The lesson keeps compact
mute and pause/resume controls; failures collapse into a red header badge that
opens the message and controls. Your avatar opens Preferences.
Progress, Conversations and Resources open modal dialogs from the fixed home footer.
Inside a lesson, select another tab to switch directly.
All lessons returns to the previous catalog position. Both routes save the
current draft and ask for confirmation if a tutor call is connected.
Next controls show an arrow with a descriptive accessible label.
Preferences use a fixed-size dialog with a sidebar for Profile, Appearance, Voice
and Learning, with compact icon navigation on small screens and sign-out at the
bottom. Only the content panel scrolls. They include system/light/dark
appearance, microphone permission and independent learning settings. Test adapters and simulated evidence are confined
to internal fixtures, never offered as an application mode.

## Learning language

From the avatar, open the settings for the current interface.

| Course | Language selector |
| --- | --- |
| English | Preferences → Learning → Idioma de aprendizaje |
| French | Préférences → Apprentissage → Langue d’apprentissage |
| Brazilian Portuguese | Preferências → Aprendizado → Idioma de estudo |

Select **Portugués (Brasil)** in the English interface, **Portugais (Brésil)** in
French or **Português (Brasil)** in Portuguese. The course sets the language
of navigation, controls and status messages.
Translation prompts, explanations and pronunciation guides keep Spanish as the teaching language.
The account preference survives reloads, reconnects and device changes. Switching
languages saves the active written practice through the normal exit guard, then
returns to the lesson catalog. An active tutor call uses the existing exit
confirmation. Each language has its own saved practice for each lesson mode;
returning restores its draft and selected photograph. Historical sessions and
preferences without a language remain English.

French includes 100 verbs from all three groups, real local photographs, Spanish meaning
and sound guides, a sourced dictionary, complete present conjugations, auxiliary
and agreement notes. The written fields are **infinitive**, **présent with je/j’**
(without the pronoun) and **masculine singular past participle**. Oral original sentences use natural infinitival,
present and complete participial constructions. These are not renamed English
past forms. The nine French constructions are présent, passé composé, imparfait,
futur proche, futur simple, conditionnel présent, passé récent, plus-que-parfait
and futur antérieur, with 162 Spanish prompts
covering all independent grammar/vocabulary selections. Resources, written checks,
tense selection, optional hints, voice controls and professor reporting are shared.
See [French curriculum](content/fr/README.md) and [parity contract](docs/french-parity.md).

[Brazilian Portuguese](content/pt/README.md) includes 110 verbs, three real
photo choices per verb and 13 translated examples per verb. Practice the
**infinitivo**, **presente** for *eu* without the pronoun, and **particípio**.
The 396 translation tasks include all 162 French source prompts at their
original difficulty and 234 additional tasks. The 13 constructions include
the progressive and three forms of the subjunctive. Each answer has a
Spanish explanation and a local Portuguese–Spanish dictionary.
Account-backed installations need the `2026-12-29-portuguese` migration.

Students can rate a verb using the badge beside its title in Resources or in
the full table at the end of the verb index. Open
**Progress → My verbs**, **Progrès → Mes verbes** or **Progresso → Meus verbos** to browse each level.
Choosing “Not rated” clears a level. Ratings are private to the student
account and independent of lesson scoring. The account database needs the
`2026-12-27-verb-levels` migration. See [Verb practice](docs/verbs.md).

## Conversation practice

Open **Conversations** (English or French) or **Conversas** (Brazilian
Portuguese) in the catalog footer. Choose a level and an activity, then
use the topic selector or the dice to try a different scene. There are 30
topics per course. The CEFR ranges and durations are suggestions.
The back arrow returns to the selected level and puts focus back on the
activity. In Portuguese, **Conversas → [Entrelinhas](content/pt/README.md#entrelinhas)**
opens pronunciation practice from any level.

| Level | Activities |
| --- | --- |
| Intermediate | Tell a story from three reviewed photographs, reconstruct a conversation, describe a place without forbidden words, speak for a minute |
| Advanced | Defend both sides, change register four times, question witnesses, negotiate under constraints |
| Very advanced | Join a dinner conversation, give a podcast interview, interpret subtext, improvise through a plot twist |

Guided play uses authored prompts. Type or dictate a reply, then submit it.
Browser dictation may process audio online. **Voice mode** in the highest
level plays the opening and subsequent replies with available local voices.
**Speak & send** starts one dictation and submits the final text immediately.
Turn voice mode off to edit a dictation before sending. The one-minute
recorder keeps audio on the device until the activity closes or resets.
These activities do not grade pronunciation.

**Improvise with AI** is optional on stories, debates, mysteries, negotiations
and the four very advanced activities. Each **Send to AI** or direct spoken
submission in that mode sends the current exchange as text to OpenAI.
**Ask for AI feedback** separately sends the exchange for review. Both
require authorized practice access, enabled paid services and a configured
server key. They can incur charges. Script playback can also incur charges
when OpenAI voices are selected. Improvised lines use device voices. A
failed request keeps the reply editable and offers guided practice.

In review, compare wording, retry a turn or mark the topic for later.
The device stores only per-account, per-course marks and an optional shared
topic and character. **Forget shared topic** removes the callback. Closing
the dialog discards the exchange. See [conversation design](docs/conversations.md)
for the storage, audio and coaching boundaries.

## Guided conversations

Open **Situations** in French or **Situações** in Portuguese, or visit
`#/situations` with either course selected. Select the scene title to change
locations. Each of the five scenes has a mission, three decisions and a short
recap in the study language. **Écouter** or **Ouvir** plays the character's
current line through GPT-Live 1.2. Type a reply or select **Parler** or **Falar**.
Listening or submitting a spoken turn can incur a new Live charge. Replaying
the last completed line with the same voice reuses it in memory. Opening a
scene, typing and resuming a draft stay silent. Written play remains available
if the voice service is unavailable.

- **Dicter** or **Ditar** uses French or Brazilian Portuguese browser dictation where available. The
  browser may process voice online. Edit or discard the text before sending.
- **M’enregistrer** or **Gravar minha voz** records up to 30 seconds locally. Replay your recording and
  choose the closest example yourself. The app discards the recording when you
  leave the step. This exercise has no pronunciation grade.
- **Un indice** or **Dica** reveals a Spanish cue and an optional example in the study language. The local
  dialogue recognizes common formulations and can ask for clarification. If
  your phrasing is unfamiliar, try again or choose a suggested expression.

The `2026-12-26-french-situations` migration enables French conversations.
The Portuguese migration extends the same session checks to Portuguese.
**Mes progrès** and **Meu progresso** show completed scenes on this device. Each scene resumes
at the last saved step or follow-up question with its pending typed draft.
Spoken text and conversation history stay out of saved progress.
See the [French scenes](content/fr/situations/README.md) and [Portuguese scenes](content/pt/README.md#guided-conversations).

## Embedded resources

Open **Resources**, **Ressources** or **Recursos** on the lesson catalog.
The reader loads the selected course on demand. Use **Índice** or **Sommaire** on narrow screens.
Search across the three sections by title, meaning, conjugation or example.
An empty search restores the section list. **Tabla comparativa**, **Tableau comparatif** or **Tabela comparativa** keeps the
compact tense reference available alongside the detailed guides.

Each Spanish-language guide links a photograph, timeline, sentence breakdown,
translated examples, a comparison, a common error and a local self-check.
Underlined sentence parts open the glossary or a verb entry. The arrows in
the header retrace visits. The links below each article follow the section order.
Search, reading history and self-check answers live only in the open dialog.
Opening it never starts a lesson or contacts the tutor.

The [content directory](src/content/resources) contains the guides and glossary.
Verb forms, sound guides, examples and photograph credits reuse the reviewed
curriculum. Add a matching scene diagram in [Timeline](src/app/resources/Timeline.tsx)
when adding a tense. The [content tests](tests/content-resources.test.ts) check
internal links, formula text, photograph hashes and language coverage.

## Local development

Requires Node >=22.15, npm and Python 3.10+. From this repository's root, install
exact dependencies and start the frontend plus the local voice broker:

```sh
npm ci --cache /tmp/lang-lessons-npm-cache
npm run dev
```

Open `http://127.0.0.1:5174/`. Opening `http://localhost:5174/` in a browser
automatically redirects to that same local origin so sign-in and session cookies
work consistently. Choose Picture, Verb or Sentence to open a
lesson. The phone icon starts the tutor, changes to hang up during a call,
and stays disabled while voice is unavailable. Checking availability does not
start media or create a call. Written verb spelling is checked locally even while voice is
disabled or paused; oral requirements still need a voice call. Sentence translation
also has an always-available writing field beside the next arrow. Write during
the same call or without a call. Local comparison runs after a 700 ms typing
pause, Enter, blur or Check, highlighting differences from the closest authored
example without rejecting other valid wording. A matched translation opens a
compact verb-tense selector, checked locally against the construction actually
written. Changing the draft resets that selection. Both steps remain available
during the same voice call. Written checks do not complete
the separate oral requirements. For verbs, write the requested forms and speak the meaning,
pronunciations and original sentences. The catalog contains Progress,
Conversations and Resources. Opening Preferences preserves the current exercise.
Sentence practice accepts translation before explanation and waits for **Next
exercise**. The hang-up button releases the microphone and connection; starting
another call keeps the same exercise. **All lessons** ends the call and returns home.

Open the avatar to edit your profile name and photo or sign out. Profile edits
are saved to your account without replacing an active exercise. The backend
validates browser timezone context for daily grouping, retaining historical
timezone boundaries. Picture, Verb and Sentence open directly in their saved
written exercise, including drafts and the selected photo. Reloading or returning
to a lesson reuses its saved practice automatically. The account has one current
practice; switching lessons preserves the other lesson's written work without
displaying a session list. Text-only navigation saves without a close dialog.
Only a currently connected tutor call requires confirmation before leaving;
historical calls do not turn written practice into a recovery workflow.

**Preferences → Sounds** lets learners turn on interface effects, adjust volume
and mute navigation or notifications independently. Effects start off. Choose
one of five original sets or five [Kenney sets](public/sounds/library/CREDITS.md)
and use the play buttons to preview each cue. The original WAVs can be rebuilt
with `python3 scripts/generate-interface-sounds.py`. All playback is local.
Effects pause during tutor calls and microphone checks. Tutor audio has its
own controls. Profile save confirmations and failures use the two notification
cues. Routine autosaves stay silent.

Use the speaker beside a word, verb form, sentence or example to hear it.
Press again to stop or choose another speaker to switch. In French and Portuguese,
open a picture's information button to hear the hint in the study language. The Spanish prompt
in a translation exercise stays silent.

Open **Preferences → Voice** to try any of the 38 [built-in OpenAI voices](https://developers.openai.com/api/docs/guides/live-conversations#voice-options).
Choose a voice for the tutor, words and examples, and guided conversations.
**Use the tutor voice everywhere** links the three choices. Turn it off to
recover your individual selections. The defaults are Calandria for calls,
the device voice for reading and a voice per character for Situations.
Changing settings never plays a sample. Playing an OpenAI sample or generating
a course reading uses API credit. Your own writing and outside dictionary
entries use an installed voice in the language of the text.

**Read aloud** offers normal speed, slower reading or hidden speaker buttons.
Reading pauses during calls and recording. It never submits an answer or grades speech.

Learning, voice, sound and appearance preferences save automatically to an account-scoped device
cache and the authenticated account in PostgreSQL. Pending changes survive offline
reloads and retry when the app becomes visible or goes online. Revision checks
merge only the fields changed locally when another device has also saved settings.
The explicit database migration includes account preferences, the single current
practice pointer and per-mode reentry tracking for legacy saved sessions.

The readiness message distinguishes calls that are turned off from missing server
credentials. A retry cannot enable a disabled service; enable it in the saved
server configuration or use the explicit voice option below.

The broker loads `accounts.local/app.env` when present, then `.env.local`; the
launcher itself does not load secrets. Existing process variables take precedence
over env files. The normal launch honors the saved `ALLOW_PAID_VOICE` value;
copying `.env.example` and configuring a key makes the phone available by default.
Set `ALLOW_PAID_VOICE=0` to keep it off, or use `npm run dev -- --no-voice` for one
run. Availability never starts a call. Ctrl-C stops both processes; either process
exiting also stops the other. It checks
ports 5174 and 8787 before starting and preserves occupied listeners. If another
project uses 8787, run `VOICE_BROKER_PORT=8788 npm run dev` to change the broker
and Vite proxy together. Set this port in the shell that starts the launcher.
For just the frontend, `npm run dev:frontend` remains available.

### Automatic local student sign-in

On a private development machine, set `LEARNING_DEV_AUTO_LOGIN=1` in the ignored
`.env.local` and restart `npm run dev`. Open `http://127.0.0.1:5174/` to enter
the catalog. Anyone with access to this local server can use the test student
while this option is enabled. Keep the server on loopback and do not forward it.

The local launcher uses the `student` email and password from the ignored
`accounts.local/local-accounts.json` through the regular server sign-in flow.
The account must already exist, be active and have an `@example.test` address.
The configured origin must match the URL above and PostgreSQL must use
`127.0.0.1` without URL options. The password stays on the server. An existing
session takes precedence. Missing or invalid credentials leave manual login available.

Sign out to switch accounts. The login page stays on `/?manualLogin` across
reloads. Open `/` to resume automatic entry. To disable it, set
`LEARNING_DEV_AUTO_LOGIN=0` and restart the launcher. This leaves any current
session valid until sign-out or expiration. The standalone broker and production
builds keep the regular login flow.

With the browser prerequisites below, `node scripts/smoke-accounts.cjs --local-student`
checks manual entry, automatic student login, session reuse and sign-out against
the local database without opening a lesson.

Vite binds loopback on port 5174 with strict port selection. It does not kill an
occupied listener or expose a public preview. All lesson hash routes reload
without server rewrites. Browsing the catalog and preferences needs no key or provider call.
Do not put credentials in `VITE_*` variables or browser code.

```sh
npm run check
npm run preview
```

For a separate built-app preview terminal, run `npm run preview` from this
repository's root after a successful build, then open `http://127.0.0.1:4174/`.
Dev and preview keep running until stopped with Ctrl-C. The voice broker is
required for voice conversations and optional model-generated written hints.

With **Offer help after written corrections** enabled in Learning preferences,
a differing written translation requests one short Spanish hint based on the
current attempt, ignoring capitalization. Hover or focus the red differences to
read the hint, or tap them on mobile; Escape and an outside tap dismiss it.
The separate voice-coach hint button is available only during an active call.
Editing, changing the sentence or disabling help cancels the
request and hides stale feedback. The existing server-only `OPENAI_API_KEY` is
used with Responses API model `gpt-6-luna` (override with `OPENAI_HINT_MODEL`).
Text hints can incur usage even when voice is disabled; browsing and local
comparison with help off make no model requests. The broker limits hint requests
to two concurrent and twenty per minute, with a 15-second timeout and no automatic
retries. Written drafts persist locally in account/session-scoped IndexedDB; hints are not persisted; up to twenty successful hints are
cached only in the mounted lesson's memory. Provider failure leaves the writing
field usable and never counts as a learner error.

`npm run check` runs the full Node suite, curriculum checks and strict TypeScript
checking before Vite builds the production app. On multicore machines these
checks run in parallel. A single-CPU runner runs them in sequence. TypeScript
keeps incremental state under `node_modules/.cache` until the next clean install.

| Command | Scope |
| --- | --- |
| `npm test` | All `tests/*.test.ts` files in up to four shards. Tests run serially within each shard and share loaded modules. |
| `npm test -- tests/assessment.test.ts` | Only the specified file or files for a short feedback loop. |
| `npm run test:isolated` | Full Node suite with a fresh process per file to diagnose shared state. |
| `npm run test:content` | Curriculum integrity and Python 3.10+ mutation tests. |
| `npm run typecheck` | Strict no-emit TypeScript checking. |

Use test-scoped mocks and clean up globals, timers and sockets after each test.
Setting a browser opt-in such as `UX_BROWSER=1` or configuring
`P2_DISPOSABLE_DATABASE_URL` automatically restores process isolation. Browser
and database coverage remain opt-in. The standalone browser helper below runs
each viewport in its own browser context.
Preview binds loopback on 4174. No new CI, hosting, security configuration
or deployment is installed by this foundation.

## Credentials and live voice

Practice requires a configured account service and login. For optional voice, use a dedicated
OpenAI project and server API key. Store the key as `OPENAI_API_KEY` in the ignored
`.env.local` file, using [.env.example](.env.example) for the variable names. If
the file already exists, preserve it; do not overwrite an existing credential.
`npm run dev:voice` loads the same optional account and credential files when
starting only the broker.
Never prefix a credential with `VITE_`; Vite exposes those variables to browsers.

With `ALLOW_PAID_VOICE=1` saved in `.env.local`, the normal `npm run dev` command
keeps voice available across restarts. To override the saved setting for one run,
stop the current launcher and use:

```sh
npm run dev -- --voice
```

Select a lesson, then explicitly start the tutor and allow the browser microphone prompt.
Opening a lesson or restoring a written draft never starts a call automatically. Starting the processes or browsing the home
screen alone makes no paid provider request. Check the
project's model access, credit balance and enforced monthly spend limit first.
An alert alone does not cap spending, and even enforced limits can allow a small
overrun while enforcement propagates. See the [official spend-limit guide](https://developers.openai.com/api/docs/guides/spend-limits).
The tutor uses [GPT-Live 1.2](https://developers.openai.com/api/docs/models/gpt-live-1.2)
over a single WebRTC connection. The saved tutor voice applies to the next
call and leaves an active call unchanged.
Live waits for the learner to start. It receives the selected photo's
reviewed description, the displayed verb or the Spanish prompt, and answers
spoken turns directly from the first exercise stage. You can interrupt it
by speaking or tapping **Interrupt**. The app leaves the mic available
while it checks your work.

A server-side `gpt-realtime-2.1` assessor hears the same speech to evaluate
pronunciation and exercise progress. It never writes the spoken reply.
Only validated audio evidence can grant oral credit. A late or incomplete
verdict cannot replay an answer or interrupt the conversation. Explicit
written questions and hint requests can still ask Live to read a validated
line. A session must confirm the exact
model before the app marks the call ready. See [voice integration](docs/voice-integration.md)
for timing, playback checks and verification limits.
Live sessions, assessment and input transcription can incur charges.
The spoken model is fixed in source. The server can select the independent
assessor through `OPENAI_REALTIME_MODEL`.
The broker needs outbound HTTPS and WebSocket access to OpenAI. Keep
`/api/realtime/session/events`, `/api/realtime/read-aloud` and `/api/realtime/situation-speech` streaming
through any reverse proxy.

Authenticated practice requires PostgreSQL and an administrator-provisioned account.
Docker is optional; no OAuth redirect or public tunnel is provisioned by the app.
Use the loopback URL for microphone testing on this computer. Physical phone
testing needs a separately prepared secure origin; emulated viewport checks do
not verify a phone microphone. See [voice integration](docs/voice-integration.md)
for transport and evidence limits.

## Browser verification

Use the selected environment's supplied Playwright and Chromium tooling. The
helper follows the retained onboarding launch approach with writable temporary
profile paths. It never disables TLS validation. Set `CHROMIUM_EXECUTABLE_PATH`
only if the environment supplies Chromium elsewhere; no browser installation is
performed. With dev and/or preview already running:

If the supplied Playwright package is outside this repository, set `NODE_PATH`
to its containing `node_modules` directory. On macOS with an existing Google
Chrome installation, use:

```sh
export CHROMIUM_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

Then run the existing helpers (omit port 4174 if preview is not running):

```sh
npm run test:browser -- 5174 4174
node scripts/smoke-motion.cjs 5174 4174
node scripts/smoke-conversations.cjs 5174
node scripts/smoke-entrelinhas.cjs 5174 4174
node scripts/smoke-resources.cjs 5174
node scripts/smoke-french.cjs 5174
node scripts/smoke-portuguese.cjs 5174 4174
node scripts/smoke-read-aloud.cjs 5174
node scripts/smoke-voice-preferences.cjs 5174
node scripts/smoke-verb-levels.cjs 5174
node scripts/smoke-situations.cjs 5174 4174
node scripts/smoke-practice.cjs 5174 4174
node scripts/smoke-live-playback.cjs 5174
node scripts/smoke-lesson-entry.cjs 4174
node scripts/smoke-lesson-navigation.cjs 4174
node scripts/smoke-design-flows.cjs 4174
node scripts/smoke-past-tenses.cjs 5174
node scripts/smoke-tense-expansion.cjs 5174
node scripts/smoke-written-sentences.cjs 5174
node scripts/smoke-preferences-layout.cjs 5174
node scripts/smoke-interface-sounds.cjs 5174
node scripts/smoke-session-continuity.cjs 5174
node scripts/smoke-voice-start-failures.cjs 5174
```

The motion helper checks turn changes, editing during success feedback, and
back navigation with normal and reduced motion. It uses a fixture account.
Set `VOICE_BROWSER_ENGINE=webkit` to repeat these checks with WebKit.

The [design review map](docs/ux-flow-review.md) covers the first visit, repeat
use, interruption and recovery. The design flows helper simulates account,
configuration, sync, microphone, lesson and sign-out failures. It also verifies
that the progress dialog resumes the latest lesson without displaying answers.
Set `EVIDENCE_DIR` to save screenshots using synthetic accounts.

The helpers check 320x640, 390x844, 844x390 and 1024x768 viewport rendering,
home cards, direct lesson URLs, back navigation, preference dialogs, theme and
independent difficulty persistence, progress dialogs, reflow and
absence of external requests. Browser transport fixtures intercept the local
broker and inject media/peer objects to check explicit startup, cancellation,
mute, pause/resume and connection failures without a provider call. These are
actual Chromium renders with simulated transport, not real audio evidence.
The live playback helper needs the Vite dev server. It connects two local
WebRTC peers in Chromium and uses synthetic tones, captions and speech events
to check the speaker during pauses, short mic bursts and interruptions. It
also checks the Web Audio delay line. It needs no device or API access.
The preferences layout helper also covers 705x924, fixed footer clearance, stable
dialog bounds, internal scrolling, sidebar sign-out and native select keyboard
behavior. Screenshots are saved to `/tmp/lang-lessons-preferences-layout`.
The read-aloud helper runs the actual lesson and resource controls with a simulated
speech engine and intercepted transport. It checks language, speed, stopping,
call handoff and unavailable local voices. Use a device with installed voices
to assess how the spoken words sound.
The voice preferences helper uses a simulated account and streamed silent PCM
to check all voice menus, sample cancellation, French and Portuguese hints, linked settings
and immediate replay on desktop and narrow screens. Set `VOICE_BROWSER_ENGINE=webkit`
to use an installed Playwright WebKit build. The separate account helper checks
cross-browser persistence with isolated local test accounts.
The interface sounds helper follows all 50 local WAVs through Chromium's Web
Audio decoder and verifies playback starts, account restoration, separate mutes,
navigation and silence during a simulated call. Set `EVIDENCE_DIR` to capture
the sound panel. Physical speakers and microphone quality require device testing.
The lesson entry helper checks fast touch navigation, data saver, delayed
authorization and restoration of the saved picture and draft. It accepts one
development or preview port and defaults to 5174.
The Situations helper checks all five scenes, streamed PCM playback, voice
unavailability, dictation and local recording with synthetic input, plus
switching and draft recovery. It mocks the voice service.
The continuity helper checks direct entry, reload and return for the three
shared exercises, including draft/identity/photo preservation and no written-only
resume/finalize controls or audio requests.
The voice-start failure helper renders safe provider-error messages with
simulated transport, verifies microphone cleanup and preserves written progress.
It never contacts a provider or validates real audio.
`SCREENSHOT_PATH=/tmp/lang-lessons-home.png` optionally captures the home screen.
Owned UI and feature fixtures run independently with
`UX_BROWSER=1 node --import tsx --test tests/ux-browser.test.ts`,
`SENTENCES_BROWSER=1 node --import tsx --test tests/sentences-browser.test.ts`, and
`VERBS_BROWSER=1 node --import tsx --test tests/verbs-browser.test.ts`.

## Contracts, ownership and privacy

- [Architecture](docs/architecture.md): defaults, evidence, interruption, staged
  coaching, persistence, provider candidate and open validation limits.
- [Parallel handoff](docs/parallel-handoff.md): exact ownership and entry points.
- [Typed contracts](src/contracts/index.ts): shared implementation authority.
- [Atlas intake](docs/atlas-intake-en-wp-01.md): coordinator-owned knowledge update.

Preferences persist under `lang-lessons.settings.v1`. IndexedDB separately stores
account/session-scoped pending structured progress, written activity and written
drafts for reload recovery. The database stores accounts, canonical sessions,
structured outcomes, usage observations and tutor-comment status. Clearing
preferences does not delete learning records. Audio is never recorded; raw
transcripts do not enter application progress/comment tables.

Continuous voice uses one provider-neutral session and a same-origin SDP broker
with permanent credentials only on the server. Run the local broker with
`npm run dev:voice`; it honors the saved voice configuration. Without
`ALLOW_PAID_VOICE=1` and a key, calls stay unavailable. See [voice integration](docs/voice-integration.md)
for adapter/controller APIs, setup, privacy and limits. Real calls require
separately scoped credentials, budget and authorization. The
[French tutor probes](docs/evidence/2026-12-27-tutor-phoenix.md) measured
real provider calls with synthetic speech. Physical microphone behavior,
pronunciation accuracy, retention and charges remain unverified.

## Model-call observability

Optional server-side [Phoenix tracing](docs/observability.md) records call
allocation, handshake, playback timing, model outcomes and available token
usage. Separately approved transcript and
interaction capture requires the explicit server flag `PHOENIX_CAPTURE_TRANSCRIPTS=true`
and a configured Phoenix collector. Capture excludes audio and professor-facing
raw traces; see [capture limits](docs/oct18-transcript-capture.md). Trace export does not need an OpenAI key or make paid model calls.

## Published reconciliation

The [October 17 reconciliation](docs/evidence/published-reconciliation-2026-10-17.md)
pins the pre-feature published code, PRs, checks and Atlas handoff. Earlier dated
receipts describe their original local revisions.

## Present, past and future practice

English sentence practice has 231 Spanish prompts across present and past simple,
continuous, perfect and perfect continuous, plus will, going to, future continuous,
future perfect and future perfect continuous. In **Preferences → Learning → Sentence
tenses**, **Préférences → Apprentissage → Temps verbaux** or
**Preferências → Aprendizado → Tempos e modos verbais**, choose all constructions
or one construction. Every tense and grammar/vocabulary combination has at least two distinct prompts. Changed settings
apply to the next prompt and preserve current progress; unsupported combinations
show a message instead of silently changing difficulty. Older saved preferences
keep the default selection of all constructions. Both verb modes retain their three spelling/form families
and use the expanded context and reference guide for original oral sentences.

See [curriculum](docs/curriculum.md) for tense/family distinctions and evidence
limits. The integrated EN-WP-08 curriculum uses the same compact lesson controls;
the dated reconciliation above remains its historical prerequisite receipt.

## Exercise photographs

Picture practice uses locally served real photographs, with one or more photos
per irregular verb. See the [image policy and free-bank comparison](content/en-wp-03/ASSETS.md)
and [photo replacement receipt](docs/evidence/real-photos-2026-10-18/README.md).
Future imagery must follow the same real-photo, source/license and visual-review
rules. Generated exercise images are prohibited.

## Account service and deployment prerequisites

Serve the frontend and authenticated API at the same configured origin. The broker
still binds loopback; the deployment operator owns hosting/reverse-proxy/TLS setup.
This change does not deploy or change network settings.

Configure server-only `LEARNING_DATABASE_URL`, `LEARNING_AUTH_SECRET` (at least 32
characters), and `LEARNING_APPLICATION_CONFIG` pointing to a JSON file. Never put
these values in Vite variables. The JSON contains `origin`, `login` and
`requestLimit`; an example without secrets is below:

```json
{
  "origin": "http://127.0.0.1:5174",
  "login": {
    "sessionExpiresIn": 86400, "sessionUpdateAge": 3600, "sessionFreshAge": 3600,
    "minPasswordLength": 12, "maxPasswordLength": 128,
    "allowRememberMe": false, "refreshSessions": false,
    "rateLimitWindow": 60, "rateLimitMax": 10
  },
  "requestLimit": { "windowMs": 60000, "maximum": 120 }
}
```

Run `npm ci`, apply migrations with `npm run db:migrate`, then run `npm run build`.
Migration is explicit and checksum-checked. Startup never applies migrations.
For managed PostgreSQL, supply both processes with the same absolute path in
`LEARNING_DATABASE_CA_FILE` and the login role name in `LEARNING_RUNTIME_ROLE`.
Use separate, server-only `LEARNING_DATABASE_URL` values without query options.
The host must match the certificate. Only loopback development can omit both
settings and use a plain connection.

* Give the migration job the database owner URL and no authentication signing key.
  Provision the runtime login with CONNECT, no memberships, and no database
  CREATE, TEMPORARY or schema CREATE privileges. Revoke inherited PUBLIC rights
  in the dedicated database first. The migration transaction reconciles explicit
  table grants after verifying all checksums, including on an up-to-date database.
* Give the web service the runtime URL and signing key. The runtime can read the
  version registry and cannot write it. Review `server/data/runtime-access.ts`
  for each new table or change in query behavior.
Bootstrap the first administrator with the operator-only command
`node --import tsx scripts/bootstrap-admin.ts --confirm-initial-administrator`.
Supply a JSON object containing `email` and `password` on standard input from a
protected input source; do not put secrets in command arguments or shell history.
The command refuses an existing administrator, hashes the password, and prints no
credential. This command was tested only with synthetic disposable accounts.
After login, administrators see **People & access**, with account email addresses,
readable account types, active status and password readiness. Technical IDs remain
inside expandable details. Create accounts with **Create account** (Student is the
default), then use **Create setup link**; use **Create password reset link** for an
existing password. Deliver the displayed link
privately yourself: no email is sent. Links expire after 30 minutes, are single-use,
and issuing a replacement revokes the previous link. Successful redemption signs
out existing sessions; users then log in normally. Configure hosting to serve
`index.html` for `/account/credentials`, preserve the fragment until the app clears
it, and keep request bodies out of proxy/analytics logs. No public signup exists. Login and password redemption share a per-process cap of
eight concurrent requests; excess work receives HTTP 429 rather than opening
unbounded database lock connections. Configure the database connection budget for
the number of application processes. The login window is shared across workers
for one normalized email address, including unknown addresses. Each admitted
request counts toward `login.rateLimitMax`. After `login.rateLimitWindow` seconds
without an admitted request the counter expires. Rejected requests do not extend
the window. Counters use a keyed digest and do not store the submitted address.
Keep an independent aggregate traffic limit at the ingress.
Students explicitly select their own IANA timezone before daily grouping is available.
Do not substitute the professor's or server's timezone.

Students sign in with their email and password to open the lesson catalog; there
is no separate student sign-in URL. The administrator account manages access and
does not double as a student account. **Sign out** is available for every role.
Inside a lesson, it follows the existing exit confirmation, progress flush and
call cleanup before revoking the login session. Canceling keeps the lesson open.
Pending logout blocks new lesson navigation and account changes; a failed request
shows an error instead of claiming success.

For local account acceptance, supply an ignored JSON fixture containing
`administrator` and `student` objects with `email` and `password`, then run the
existing supplied Chromium tooling with:

```sh
ACCOUNT_SMOKE_CREDENTIALS=/path/to/private/local-accounts.json node scripts/smoke-accounts.cjs
```

The smoke is restricted to loopback. It uses the real local account/database API,
checks entry through `localhost` (including credential-link fragments), both roles
and logout after written practice, and blocks provider requests. API origin
validation remains active; only development document navigation redirects.
Keep its credentials out of Git and shell arguments. Mocked race checks are
separate from this real local acceptance.

Tutor time is an orientative browser measurement, not server-verified connection
time. Missing observations display unavailable. Combined time counts interval
overlap once. Confirmed close cleans up known provider calls; unknown historical
interaction may yield explicit insufficient-evidence feedback instead of a fabricated
comment. An unresolved in-flight provider creation/failed cleanup remains blocked
until reconciliation; the server never assumes an unknown call has ended.

Written-only use needs no provider key. Optional tutor calls require the existing
explicit voice opt-in; optional text hints may incur usage independently. Phoenix
content capture stays disabled unless explicitly configured. Real voice, physical
device and live Phoenix acceptance were not performed by synthetic tests. Set and
verify operational retention/deletion/access policies before real learner use.
Historical GitGuardian findings on fabricated test credentials remain disclosed;
a NEUTRAL scanner check is not a clean result.


The Portuguese picture dictionary uses the 110 [original verb records](content/pt/verbs.json).
**Preferências → Créditos** includes a downloadable copy. The sentence dictionary,
glosses and exercise examples are also original course material.

The picture dictionary uses reviewed, locally served snapshots for all 25 English
and 100 French verbs. Definitions, POS and IPA retain exact revision attribution and
CC BY-SA 4.0 notices. The English collection has 24 sourced usage examples. Every
French entry has an original course example. Preferences > Credits
contains the source revision links, reuse notice and downloadable attributed snapshot.
The exercise separates the lemma, pronunciation, definition and examples without
repeating source links. Missing fields remain unavailable.
See [dictionary source/reuse notice](src/features/verbs/dictionary/NOTICE.md).
