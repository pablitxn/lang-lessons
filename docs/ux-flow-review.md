# Product design review

Use this map to review the student, teacher and administrator journeys together.
A successful path covers the first visit, a repeat visit and a return after an
interruption. For each network-backed surface, also check a delayed response,
empty result, permission failure, partial success, retry and navigation away.

| Journey | Key interaction | Acceptance criteria |
| --- | --- | --- |
| 01 · Startup and sign-in | Open the app, sign in, refresh after expiry | Failed configuration can be checked again. Account lookup has its own retry. Invalid sign-in returns focus to an actionable message and clears the password. |
| 02 · Account setup | Open a private link, choose a password, return to sign-in | Remove the fragment promptly. A transient policy failure allows retry on the same page. A mismatch stays local. An expired link explains how to get another. |
| 03 · First visit and catalog | Pick a language and recognize the three lesson types | Covers and labels convey the task. The fixed tools leave the final lesson accessible. The empty progress view offers a starting point. |
| 04 · Lesson changes | Open a lesson, switch directly, go back, use browser history | Only committed navigation starts a session. An early second tap and a retry use the same save guard. Restore the catalog position. |
| 05 · Picture and verb | Inspect the cue, fill forms, correct mistakes, move to the next prompt | A delayed photo reserves its space. A failed photo leaves a Spanish clue and navigation. Keyboard focus follows the learner’s action. |
| 06 · Sentences | Translate, review, rewrite and select a tense | Keep the current draft. The tense choices reflow. Only show explanations and later steps when allowed by the assessment. |
| 07 · Corrections and hints | Review spelling, request help, handle an unavailable tutor | Distinguish a correction from an unverified answer or service error. Keep the review and privacy consequences visible in preferences. |
| 08 · Dictionary | Select a word, retry a lookup, dismiss the definition | Separate missing entries from transport failures. Toggling and Escape restore a usable focus target. Ignore stale answers. |
| 09 · Tutor and microphone | Check permission, start, mute, stop, resolve an earlier call | The permission test releases the device. Explain a blocked, missing or busy microphone. Preserve writing during outages. Never start a call on retrying availability. |
| 10 · Drafts, sync and leaving | Save locally, lose connection, reconnect or cancel leaving | Distinguish local storage from account sync. Offer one action when both activity and progress requests fail. An exit retry preserves the original destination. |
| 11 · Progress and resume | Open the summary, return to the latest lesson | Read current practice only while the dialog is open. Count filled fields on this device separately from correctness. Never show draft text or infer pronunciation. Handle another language, no local draft and unavailable service. |
| 12 · Profile and avatar | Change a name, upload a photo, pick a style or cancel | Associate errors with the affected field. Arrow keys reach avatar choices. Stale image jobs cannot replace a newer selection. |
| 13 · Preferences | Change theme, app icon, sounds, language, tense, difficulty or help | Keep settings navigation stable. Save feedback remains visible while scrolling. Sync retry preserves pending fields. Changing language in a lesson returns to the learning settings after a successful exit. |
| 14 · Resources and credits | Read a guide, search, compare tenses, check a source | Keep the index and close action reachable. Retry a failed download without losing the account or session. Keep attribution accessible. |
| 15 · Sign-out | Leave from the catalog or active lesson, cancel or retry | Shared exit rules still apply. A failed sign-out does not pretend the user is signed out. A successful sign-out returns to sign-in. |
| 16 · Administration | Find an account, filter the current page, change access or prepare a link | Explain scope and effects before confirmation. Preserve incomplete creation forms during unrelated edits. Keep permission denial, conflict and unknown outcomes distinct. |
| 17 · Teacher workspace | Find a student, select a day, inspect sessions and comments | Keep the selected student and day identifiable. Check paging, stale responses, denied access and empty days with the teacher workspace owner. |

## Checks across journeys

- At 320 px, 390 px, landscape and desktop widths, check the whole page, modal
  body, focus indicator and the last action. Repeat at 200% text size and with
  the software keyboard on a physical phone.
- Repeat with both curricula, light and dark themes, increased contrast and
  reduced motion. Use Tab, Shift+Tab, Escape and the relevant arrow keys.
- For unexpected responses, avoid rendering raw server errors and never log
  credentials, personal drafts, recordings or provider payloads.
- Validate simulated provider failures separately from live voice, microphone
  hardware and physical mobile testing. See the dated evidence for actual coverage.

The progress summary is deliberately scoped to the current account’s latest
lesson and the local draft. Historical statistics require a separate student
data source. Teacher reporting endpoints remain scoped to their existing roles.
