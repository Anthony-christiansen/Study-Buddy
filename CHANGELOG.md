# Changelog

All notable changes to Study Buddy. Versions follow [Semantic Versioning](https://semver.org/). The in-app release history lives in `data/releases.json`.

## [2.6.0] — 2026-12-15 — Audit fixes: listening credit, places, battle exposure, and a lecture check

A reliability and assessment-validity release in response to the independent audit of v2.5.0 (findings SB25-01 to SB25-12). As for 2.5.0, the audit's six-page document was not available in this session; only its summary was. Each finding was checked against the code of `main` at `b121992`, and every player-level finding was reproduced against unchanged 2.5.0 in a browser before it was fixed, with the new `tests/e2e/audit-2.6.mjs` (13 of 19 checks failed on 2.5.0; all 19 pass on 2.6.0). As agreed with the owner, the new questions and labs (SB25-10) are a separate release, 2.7.0. This release is for D465 Data Applications; the archived D361 guide is unchanged.

### Listening credit (SB25-01, SB25-02, SB25-03)
- **Reaching the end of a lecture with chapters skipped no longer erases what you heard (SB25-01).**
  - Reproduced on 2.5.0: hear chapter 1, skip to the last chapter and finish it. The lecture's place and the coverage of every chapter were deleted.
  - Now, if a lecture reaches its end without every chapter heard, the coverage is kept, the lecture resumes at the first chapter still to hear, and a notice says so. A lecture that is complete clears its place as before.
- **An older backup can no longer bring back coverage of a lecture you have since completed (SB25-02).**
  - Reproduced on 2.5.0: importing a backup from before a lecture was completed restored that finished pass's place and coverage.
  - Now a completion closes a pass: places and coverage saved at or before a lecture's latest completion, in either copy, are dropped when merging. A new pass after the completion is merged as before.
- **Listening is credited from what the browser actually played (SB25-03).**
  - Reproduced on 2.5.0, with updates held back to one every 10 seconds (as phones do in the background): a chapter played to the end earned no credit, because gaps over 3 seconds were treated as seeks.
  - Now credit comes from the audio element's own record of played time (`audio.played`), which is complete however often the page is updated and never includes time skipped by a seek. Coverage is still 100 slices per chapter, and replays still add nothing.

### Places (SB25-04, SB25-05, SB25-06)
- **Switching between the recording and the device voice keeps your place (SB25-04).**
  - Reproduced on 2.5.0: switching from the device voice back to the recording restarted the chapter at 0:00, and the device voice kept its own estimated clock.
  - Now both engines use one position on the recording's timeline, by segment. The recorded segments and the device voice's segments are the same list, so a place converts exactly: the recording resumes at the paragraph the device voice was reading, and the device voice starts at the paragraph the recording was playing.
- **Narrator migration edge cases (SB25-05).**
  - Reproduced on 2.5.0: places in an imported pre-Lily backup were not mapped to Lily's recordings until the page was reloaded.
  - Now an import or a restore maps imported places straight away.
  - Places from more than one earlier narrator are each mapped with their own timings.
  - If an earlier narrator's timings cannot be loaded (for example offline), its places are left for a later load instead of being moved to the start of a paragraph and marked done.
  - A paused lecture re-reads its saved place after an import, so its older in-memory place is not written back over the imported one.
- **Rapid navigation (SB25-06).** As in the 2.5.0 audit, this did not reproduce: three bursts of 25 random taps (chapter and lecture navigation, skips, seeks, play/pause and engine switches) left the player, the audio element and the saved place agreeing on 2.5.0 and on 2.6.0. The burst test now also switches engines, and it runs in CI in all three browsers.

### Durations (SB25-07)
- Reproduced on 2.5.0: playlist lengths, the lecture page and the concept page used a 150 WPM estimate while the course totals used the recordings' real lengths (the full course showed 7,569 s in one place and 7,574 s in another).
- Now every duration uses one rule. Playlists also show their time left.

### Saved data and two open tabs (SB25-08)
- **Every stored field is validated.** Baseline levels, notes, labs, an open practice session and an open boss battle are now checked on load, like attempts and listening. A malformed value is set aside instead of breaking a page (an open battle with an item index past its end, for example).
- **Settings changed in one tab are no longer overwritten by another.** Reproduced on 2.5.0: changing the speed in one tab while another was playing was undone within seconds by the playing tab's autosave. Tabs now pick up each other's settings as they change.
- **Only one tab plays at a time.** When a lecture starts in one tab or window, any other tab that is playing pauses, saves its place and says why.

### Boss battles (SB25-09)
- **Items you have seen count as seen, whether or not the battle was submitted.**
  - Reproduced on 2.5.0: an item counted as "seen" only once its battle was submitted, so items viewed in a battle that was never finished could appear again and count as fresh evidence.
  - Now each item is recorded on the battle as soon as it is shown. Later forms draw unseen items first, and readiness counts items seen in unfinished battles as reused.
- **New: Abandon battle.** Leaves a battle without a score. The items already seen stay recorded.

### From listening to recall (SB25-11)
- **New: Lecture check.** After listening, "Lecture check · 3–5 questions" under *After listening* gives a short, closed-book quiz on that lecture's concepts.
  - It uses practice questions only, never held-out battle items.
  - It skips concepts your practice already shows as mastered (unless that is all of them), puts the weakest first by baseline and evidence, and pitches difficulty from your results.
  - It has no hints, gives corrective feedback after each answer, and counts as practice evidence. Listening still never counts toward mastery or readiness.
- When a lecture completes, the check is highlighted and announced.

### Accessibility
- The accessibility scan now also covers the lecture check and the boss battle page (16 pages, desktop and iPhone 13 size). It found two issues that predate this release, both fixed:
  - the readiness check icons had a label screen readers could not use (`aria-prohibited-attr`);
  - the small option numbers (1., 2., …) in practice questions were at 4.49:1 contrast, just under 4.5:1.

### Tests
- New `tests/unit/audit-2.6.test.js` (13 tests) and `tests/e2e/audit-2.6.mjs` (19 checks), the latter run first against unchanged 2.5.0.
- CI runs the new E2E suite in Chromium, Firefox and WebKit.
- Results:
  - **Local (Chromium):** unit and content 144/144; core E2E 82/83 (the one failure is the archived D361 page loading Google Fonts, which this sandbox blocks; it passes in CI); Lecture Mode 36/36; usability 53/53; 2.5.0 audit 15/15; 2.6.0 audit 19/19; accessibility 16/16.
  - **CI run 49707767486 on `8826773`:** unit 144/144; spreadsheet verifier 133/133; Chromium 153, Firefox 155 and WebKit 26.6 each passed core 83/83, Lecture Mode 36/36, usability 53/53, 2.5.0 audit 15/15, 2.6.0 audit 19/19 and accessibility 16/16.

### Not in this release
- **SB25-10 (question bank depth and answer validation)** moves to 2.7.0, as agreed: about 330 practice and 120 held-out questions, generators for the six concepts without one, and up to 12 labs, each answer checked by execution where possible.
- **SB25-12 (narration quality and course portability).** No change. Pronunciation of R functions, SQL and spreadsheet terms was checked against Kokoro's phonemes in 2.5.0; a listen-through by a person is still outstanding. The platform remains course-agnostic (D465 content lives under `courses/d465`).
- **Not verified here:** a real iPhone (locked-screen playback, Bluetooth, interruptions, VoiceOver). Background throttling was simulated in the browser, not tested on a device.

## [2.5.0] — 2026-12-09 — Audit fixes: reliable listening credit and resume, and a new narrator (Lily)

A reliability release in response to an independent audit of v2.4.0 (findings SB24-01 to SB24-12). The audit document itself was not available in this session, so each finding was validated from its title against the code of `main` at `f6e0b5c`. Where practical, the defect was reproduced on the live 2.4.0 site before it was fixed, using the new `tests/e2e/audit.mjs`. The voice change was requested at the same time. Nothing was redesigned or removed.

### Listening credit (SB24-01, SB24-02)
- **Interrupted listening now adds up.**
  - Reproduced on 2.4.0: 45% of a chapter, then closing the app, then the rest earned no credit, because played time lived only in memory.
  - Now the parts of each chapter you have actually heard are saved with your place (100 slices per chapter), so listening before and after a pause, a reload or a restart adds up.
- **Replays no longer inflate credit.**
  - Reproduced on 2.4.0: playing the first 40% twice, then the last 15%, counted as a heard chapter.
  - Now hearing the same part again adds nothing; seeking and skipping add nothing.
- A chapter is recorded as heard as soon as 60% of it has been heard, even if you stop before its end, and once per pass.
- A lecture still completes only when it reaches its end with every chapter heard, as in 2.4.0.
- Completing a lecture clears its coverage, so a re-listen must cover it again, as before.
- With the device voice, only sentences actually spoken count.

### Resume and navigation (SB24-03, SB24-04, SB24-06)
- **Chapter navigation keeps saved places (SB24-03).**
  - Reproduced on 2.4.0: Next chapter on a lecture's last chapter, and Previous chapter at the start of its first, opened the neighbouring lecture at 0:00.
  - Both now go through the same path as Next lecture and Previous lecture, so the neighbouring lecture resumes at its saved place.
- **Rapid navigation (SB24-04).** This could not be reproduced in Chromium on 2.4.0. It was hardened anyway:
  - each play request carries a generation number, and a superseded or aborted play is ignored instead of reported as a failure;
  - the pause the browser fires while a seek settles is no longer treated as the user pausing;
  - the think-pause timer after a chapter no longer fires into a lecture or chapter you have already left.
- **Resume edge cases (SB24-06).**
  - Reproduced on 2.4.0: a saved chapter number beyond the lecture's last chapter (possible after a content update) kept its old time in a different chapter.
  - Reproduced on 2.4.0: a saved time at or past the chapter's end skipped straight to the next chapter.
  - An out-of-range chapter now starts the lecture at its beginning. A time past the end is placed one second before the end of that chapter.

### Device voice (SB24-05)
- Reproduced on 2.4.0 with a simulated voice: a sentence that failed or stalled was skipped silently.
- Now a failed sentence is retried once. If it fails again it is skipped, and a notice names the chapter, says that a sentence was skipped and suggests the recorded audio or another voice. The notice stays up when playback moves to the next chapter.
- A skipped sentence does not count as heard.

### Progress and remaining time (SB24-07)
- Reproduced on 2.4.0: the time left for the course and for the current lecture were worked out in different ways and disagreed (the course total showed 2 h 05 where the lecture-by-lecture total was 1 h 59).
- Both now come from the same calculation, based on your saved place and the measured length of the recorded audio at your speed. The course total also updates as audio plays.

### Data (SB24-08, SB24-12)
- Saved data from 2.4.0 opens unchanged. The new fields (coverage and narrator) are checked on load and on import; malformed values are dropped, never trusted.
- Importing or merging two copies keeps the newer place and combines the parts of each chapter heard in either copy.
- **Save failures are now shown (SB24-12).** If the browser refuses to save (for example, storage is full or blocked), a notice appears straight away, at most once a minute. Previously this was silent.

### Accessibility and mobile (SB24-10)
- New automated accessibility scan (axe-core) of six pages on desktop and an iPhone 13 viewport. It found two issues, both fixed:
  - the playlist's play buttons had a spoken name that did not include their visible text (WCAG 2.5.3);
  - code and transcript blocks that scroll could not be reached by keyboard.
- Testing on a real iPhone was not possible from this environment.

### New narrator: Lily
- **The default narrator is now Lily** (`bf_lily`, British English, Kokoro-82M), replacing **Heart** (`af_heart`, American English). The request said the previous voice was Emma; it was Heart.
- All 31 D465 lectures (122 chapters) were regenerated with Lily at 150 WPM; 187.5 and 225 WPM are the same files played at 1.25× and 1.5×, as before.
- **Natural delivery.** Each chapter is synthesized at a natural speaking pace and then adjusted to 150 WPM. Where the adjustment would be large, the chapter is synthesized again at a closer pace and the better result is kept.
  - 88 of 122 chapters needed an adjustment of 7% or less.
  - The other 34 needed up to 20% (×0.93 to ×1.20). They are mostly short chapters, whose fixed pauses are a larger share of the time.
  - Every chapter measures 149.6–150.0 WPM.
- **Pronunciation.** Technical terms were checked by Kokoro's own phoneme output, since speech-recognition models could not be downloaded here. Fixes:
  - the letter "A" read as "uh" in mid-sentence (column A, N A, A E S);
  - plurals such as NULLs, IDs and CSVs losing their "s";
  - D465, LaTeX, install.packages, tidyverse, N/A, CO and UT.

  A content test now fails if any of these return.
- **Your listening is kept.**
  - History, completions and speeds are unchanged.
  - Saved places are moved to the matching point in Lily's audio, sentence by sentence, using the timings of the old audio (kept in `audio/timings-af_heart.json`). This happens once, the first time 2.5.0 opens the lectures.
- **Cache validation.** Each audio file name and manifest entry now carries the narrator. A chapter is played only if both its text and its narrator match; otherwise the device voice reads it.
- **Configurable.** Lily is the default for every future course. A course can set another narrator in `lectures/index.js`, and the build script accepts `--voice` and `--lang`.

### Tests
- New `tests/e2e/audit.mjs`: one check per reproducible finding, plus the narrator and the place mapping. It was run against the live 2.4.0 site first to confirm the defects.
- New `tests/e2e/a11y.mjs` (axe-core).
- New unit tests in `tests/unit/audit-2.5.test.js`. The content tests now check the narrator in the manifest and for mispronounced tokens.
- Both new E2E suites run in CI in all three browsers.
- Results:
  - **Local (Chromium):** unit and content 131/131; core E2E 83/83; Lecture Mode 36/36; usability 53/53; audit 15/15; accessibility 12/12.
  - **CI run 48412968944:** Chromium 153, Firefox 155 and WebKit 26.6 each passed 83 + 36 + 53 + 15 + 12 checks; unit 131/131.
- **Found while testing, fixed before release:**
  - a missing variable in the chapter-end code;
  - lectures marked complete part-way through their last chapter;
  - a lecture chapter whose old recording was wrongly kept by the build script.

### Release record
- **Merged:** pull request #12 as merge commit `0f1cb4e` (`0f1cb4ebec2a5415920106d739a2e53f6a673f8c`), on 2026-12-09.
- **Deployed:** GitHub Pages deployed it. The live site's files (index, scripts, the audio manifest, an mp3 and the old-voice timings) were compared by hash with the commit, and all match.
- **Against production (Chromium):** core 83/83, Lecture Mode 36/36, usability 53/53, audit 15/15, accessibility 12/12.
- **Rollback:** `git revert -m 1 0f1cb4e` on a `claude/*` branch, then open and merge a PR. See `docs/ROLLBACK.md`.

### Not changed, and limitations
- **SB24-09 (assessment independence).** No new defect was found. Readiness and boss battles were already independent of practice since 2.2.0 and are covered by tests.
- **SB24-11 (content accuracy and question depth).** These were not reviewed in this release, because the audit's specific items were not available. Pronunciation was addressed as above.
- **Not verified here:**
  - a real iPhone, a screen reader and background playback with the screen locked;
  - listening to the full narration by ear.
- **After deploy, a browser holding cached copies** can take up to about 10 minutes to pick up the new audio and scripts. Until then it may use the device voice for a chapter.

## [2.4.0] — 2026-12-08 — Lecture Mode usability

Released in response to learner reports: it was hard to find where you left off in a lecture, and hard to skip between sections.

### Audit of 2.3.0 (what was wrong)
The existing player and hub were reviewed before any change. Each finding is fixed in this release; nothing was duplicated where an existing control could be improved instead.
- **Places were lost when moving between lectures.**
  - Previous lecture, Next lecture and automatic advance opened the other lecture at 0:00, ignoring its saved place.
  - The lecture being left was not saved first, so up to 5 seconds of it could be lost.
- **Finished lectures kept their end position.** Opening one again "resumed" at its last second, and the Continue card kept pointing at the finished lecture instead of the next one.
- **Nothing was restored when the app opened.** The saved place was only used once you found and tapped the lecture again. The mini-player stayed hidden until then.
- **"In progress" was shown for any lecture that had merely been opened.** A one-second open made a lecture look started.
- **The progress bar was display-only.** The underlying seek did not save, was not clamped to the chapter, and did nothing with the device voice.
- **On phones the mini-player hid Next chapter** (screens 520 px or narrower) and had no Previous chapter button.
- **Course structure was split across the page.** Chapters appeared only on each lecture's page, and modules were in a separate "By module" list.
- **The Continue card lacked detail.** It did not show the module or the timestamp, and it sat below other content.

### Changed
- **Continue Listening is the first card on the Lectures page.**
  - It shows the module, lecture, chapter, the time in the chapter and the time left in the lecture at your speed.
  - One large button resumes ("▶ Resume at 4:12"), pauses, or moves on to the next lecture after a completion.
  - It updates live while audio plays.
- **Automatic resume.** When the app opens, or the page is refreshed, the last lecture is loaded at its exact saved place, paused, and shown in the mini-player and the Continue card. One tap resumes. Browsers, including Safari on iPhone, do not allow audio to start without a tap, so playback itself is not started automatically.
- **Course playlist.** A collapsible list on the Lectures page, organized by module, then lecture, then chapter.
  - "Expand all" and "Collapse all" buttons are provided, and the existing search and filters now work on it.
  - It opens and scrolls to the active lecture and chapter automatically. Only the list scrolls; the page does not jump.
  - One tap plays or resumes a lecture, or jumps to a chapter. A chapter that holds your saved place resumes there.
  - Each lecture also has a link to its transcript page.
  - The same list is in a drawer on each lecture page, opened at that lecture.
- **Status marks.** Completed (✓), In progress (◐), Now playing (▶ highlighted) and Not started (○) are shown on modules, lectures and chapters. Each mark also has a text label for screen readers.
  - A lecture counts as in progress only once a chapter has been heard, or its saved place is past the first five seconds.
- **Draggable progress bar** on the lecture page, with elapsed and remaining time for the chapter.
  - It has a 44 px touch area and works by drag, tap or arrow keys.
  - Dragging does not move playback until you let go. Seeking never counts as listening.
  - Seeking also works with the device voice, to the nearest sentence.
- **Persistent controls.** Previous chapter, back 15 s, play/pause, forward 30 s and next chapter appear on the lecture page and in the mini-player on every page, including on phones. Each is at least 44 × 44 px.
  - The mini-player is hidden on the page of the lecture that is playing, where the full controls are.
  - The mini-player shows the module, the chapter number and the time.
- **Skip lecture** and **Previous lecture** buttons on the lecture page. Skipping moves on without marking the lecture completed or heard, and keeps its place.
- **Separate progress for each lecture.** Every lecture keeps its own place when you switch between them, whether by the playlist, the lecture buttons or automatic advance.
  - Finishing a lecture clears its place, so replaying it starts from the beginning, and the Continue card moves on to the next lecture.
- **Speed changes keep your place.** With recorded audio the position is unchanged. With the device voice, the current sentence restarts at the new speed.
- **Two progress indicators:** "This lecture" (percent and time left) and "Course" (lectures completed and time left), on the Continue card and the lecture page.
- Your place is saved every 3 seconds (was 5), as well as on pause, on chapter change, on lecture change and when the page is hidden.

### Fixed
- A just-loaded audio file briefly reports 0:00 before the saved place is applied. That moment could be taken as your position, so the player now ignores time updates until the seek is applied.
  - This was found through a test server without HTTP range support. GitHub Pages supports range requests (checked: it answers 206 Partial Content for the audio files).

### Testing
- New suite `tests/e2e/lectures-ux.mjs` (53 checks) covers the reported problems:
  - first visit, one-tap lecture and chapter play, and status marks;
  - dragging the progress bar, back 15, forward 30, and previous and next chapter;
  - speed changes in both directions;
  - switching from lecture A to B and back to A;
  - skipping a lecture;
  - refreshing the page;
  - closing and reopening the app (a new browser context with the same stored data);
  - automatic expansion and scrolling of the playlist;
  - finishing a lecture;
  - iPhone 13 touch-target sizes and no horizontal overflow.
- New unit test for the lecture-status rule.
- New `tools/serve.mjs`, a dependency-free static server with HTTP range support, now used by `npm run serve` and CI. Python's `http.server`, used before, cannot serve partial content, so audio could not be seeked against it.
- Existing suites were updated for the new layout.

### Unchanged
Lectures, audio files, speaking rates, the stored speed setting, completion and XP rules, listening history, quizzes, assessments, mastery and readiness. D361 is untouched. No stored data format changed: 2.4.0 reads the same `listening` record as 2.3.0.

### Release record
- Merged as `8d532bd` (pull request #10). GitHub Pages deployment run 48103304138 succeeded. The live files match `main` by SHA-256.
- CI run 48099811352: unit 114/114, and E2E 83/83, lectures 36/36 and usability 53/53 in each of Chromium 153, Firefox 155 and WebKit 26.6.
- Against production (Chromium): 83/83, 36/36 and 53/53.
- Rollback: `git revert -m 1 8d532bd` (see `docs/ROLLBACK.md`). No stored data changes in either direction.

### Not verified
Not tested on a real iPhone, with the screen locked, with lock-screen or Bluetooth controls, or with a screen reader. iPhone layout and touch targets were checked in Playwright's iPhone 13 emulation (and WebKit in CI), which is not the same as Safari on a device.

## [2.3.0] — 2026-12-08 — Lecture Mode

### Version number
The request for this work was titled "v2.2.0 Learning and Lecture Mode Upgrade". Version 2.2.0 had already been released earlier the same day (below), so this ships as **2.3.0** to keep the release history unambiguous.

### Added: Lecture Mode
- **Lectures** is a primary navigation item for each course. The listening design follows the study-guide audio in the OHS reference repository: one utterance per sentence, a stall watchdog, accent-aware voice choice and a words-per-minute calibration table.
- **D465 lectures (content 0.4.0):** 31 lectures, 18,909 words, about 2 h 6 min at 1×.
  - One orientation, one lecture per concept (22) and one exam review per module (R1 and R2 share one).
  - They are written for listening: code is spoken in words ("the pipe", "the assignment arrow"), with analogies, common mistakes, verbal retrieval prompts with answers, chapters and a closing summary.
  - Each cites its public sources. Tests check coverage, the schema, spoken-text hygiene and that no held-out question appears.
- **Speaking rates:** Normal 1× = 150 WPM, Fast 1.25× = 187.5 WPM, Accelerated 1.5× = 225 WPM, shown as multiplier and WPM.
  - Durations are computed from each lecture's word count.
  - The player shows the target rate next to the rate actually measured.
  - The chosen speed is a platform setting, so it persists across sessions and courses.
- **Recorded audio:** synthetic speech from Kokoro-82M (Apache-2.0), generated offline and stored as static MP3s, with no paid service and no credentials.
  - Each chapter is time-stretched to 150 WPM; measured rates are 149.4–150.0 WPM.
  - A text hash per chapter means edited text is never played with stale audio: the player falls back to the device voice instead.
- **Two engines.**
  - Recorded audio plays through an HTML audio element with Media Session metadata and controls (play, pause, skip 15 s back and 30 s forward, previous and next chapter, seek). This is the route most likely to work with Bluetooth, car audio and the lock screen.
  - Device speech synthesis is the fallback, or can be chosen, with voice selection and per-voice rate calibration.
- **Player controls:**
  - play and pause, resume, restart, skip back and forward, previous and next chapter, chapter list;
  - optional automatic advance to the next lecture;
  - progress bar with elapsed and remaining time;
  - transcript that highlights the paragraph being spoken, with optional follow-along scrolling;
  - optional extra thinking pause (5 or 10 s) after retrieval prompts;
  - after-listening quiz links;
  - position autosaves every 5 s, on pause and when the page is hidden;
  - a mini-player that persists across pages, with large touch targets and safe-area padding.
- **Hub:**
  - Continue Listening card;
  - total time, completion, remaining time and by-module progress, at the selected rate;
  - recommendations;
  - search and filters;
  - listening history.
- **Playlists:** Complete course, Personalized (unmastered concepts, unheard first), Module and concept selection, Exam review, Misconception review (from your missed answers) and Resume, each with its time at the selected rate.
- **Dashboard** Continue Listening card, a listen line on each concept page, and a Lectures section on the Method page.

### Learning-science guard rails
- Listening is recorded as **exposure** only. It never changes mastery, review schedules or readiness, and it is not assessment evidence. A unit test checks that mastery is identical with and without listening events.
- **Lecture XP is modest and capped:**
  - 10 XP for the first completion;
  - 3 XP for a spaced repeat at least 3 days later, at most twice per lecture;
  - at most 30 lecture XP per day.
- A chapter counts as heard only when at least 60% of it was actually played. Seeking ahead does not count, and completion needs every chapter heard.

### Data
- New per-course `listening` store (events, positions). Archived courses keep their lectures and listening history.
- Export and import merge listening events by id, so cross-device transfer does not double-count. Older versions ignore the new field.

### Content (0.4.0)
- Held-out bank 96 → **100**: one new item each for data validation, RStudio, ggplot2 and R Markdown outputs.
- Practice bank unchanged at 203 (target ≈330 not reached; see CONTENT_GAPS).

### Tests
- New suites: `tests/unit/lecture.test.js` (13), `tests/content/lectures.test.js` (10) and `tests/e2e/lectures.mjs` (Lecture Mode in the browser), which is added to CI.
- CI: unit 113/113; Chromium, Firefox and WebKit each pass the platform suite (83/83) and the Lecture Mode suite (36/36). The full record is in [docs/TESTING.md](docs/TESTING.md).
- **Fixed before release** (found by cross-browser CI):
  - WebKit 390 px overflow on the lectures hub, caused by long `<select>` option text;
  - Firefox headless runners have no audio device, so CI now adds a virtual one (the player's device-voice fallback worked);
  - a test race that reloaded during a module import.

### Known limitations
- **Not tested on a real iPhone, with the screen locked, over Bluetooth or in a car, or with a screen reader.** Background playback and lock-screen controls are implemented the standard way but **not claimed to work** until tested on a device. Device-voice speech usually stops when an iPhone locks.
- The synthetic audio was not checked by a person listening end to end, or by speech recognition (the model hosts were blocked here). Pronunciation of code terms relies on a spelling lexicon.
- No subject-matter expert has reviewed the lectures.
- Practice bank still 203 of about 330. BigQuery behaviour still checked against documentation, not executed.

### Deployment record
- Pull request: https://github.com/Anthony-christiansen/Study-Buddy/pull/8
- Merge commit: `2c764b498af6db539fa655a801a37991919a5785`
- Pages run: success, https://github.com/Anthony-christiansen/Study-Buddy/actions/runs/47970163536
- CI on the merge commit (run 47970165321): success in Chromium, Firefox and WebKit.
- Verification against production (2026-12-08):
  - all 185 deployed files (app, courses, 122 lecture MP3s and the manifest, docs, data) hash-match `main`, and the live `APP_VERSION` is 2.3.0;
  - Lecture Mode E2E passes 36/36 (Chromium), including recorded audio measured at 149.9 WPM at 1×, 187.4 at 1.25× and 224.9 at 1.5×;
  - the platform E2E passed 82/83 on the first run. "corrupted data: app still loads" failed because of the test's fixed 500 ms wait after a reload over the network; two reruns passed 83/83. The test now waits for the page heading (follow-up commit).

### Rollback
Revert this release's merge commit (`git revert -m 1 2c764b4`). 2.2.0 ignores the `listening` field and lecture XP disappears from totals; attempts, mastery and readiness are unaffected.

## [2.2.0] — 2026-12-08 — Trustworthy readiness, pre-assessment-first workflow, verified content

### Why
An independent review of 2.0.1/2.1.0 (findings SB-01 to SB-12) found that readiness could be earned by re-taking the same held-out questions, settings accepted impossible values, several concepts were thin, recognition-only items could overstate understanding, and the main page needed a relaxed CSP for WebR. This release fixes those first and adds a faster, pre-assessment-first study loop.

### Changed: learning engine (rules version 2)
- **Readiness needs independent boss battles (SB-01).** A passing battle counts only if:
  - at most 20% of its items appeared in any earlier battle, passed or failed;
  - at most 20% of its problem families overlap a pass that already counted;
  - it has at least 15 items;
  - it is on a later day than the last counted pass.

  Each battle shows whether it counted, and why not. Earlier battles are re-evaluated under this rule; the dashboard explains that once.
- **Rules are versioned (SB-12).** `RULES_VERSION`/`RULES_HISTORY` in `config.js`; boss sessions record `rulesVersion` and `contentVersion`; the Method page lists the history.
- **Strict settings validation (SB-05).** Unknown keys, wrong types, out-of-range numbers, non-increasing review intervals and impossible combinations (due + weak shares above 1; an accuracy window smaller than the variants required) are rejected and fall back to defaults. The Settings form uses the same ranges and refuses invalid values with the reason.
- **Quest fixes** found by new tests: the transfer share is now the remainder of due + weak, as Settings always said (the selector had used a separate value); a quest with few due reviews no longer comes up one item short.
- **Adaptive difficulty:** item choice leans toward easier items for weak concepts and harder items for solid ones. Unseen items still come first.
- **Mastery audit:** 14 new edge-case tests (sparse evidence, assisted answers, repeated variants, same-session retries, lapses, out-of-order imports, interval cap, misconception clearing). No defects found in the mastery gate.

### Added: pre-assessment-first workflow
- **Diagnostic:** one fresh question per concept that has no evidence yet, skipping areas marked Strong, weakest areas first, no hints. It is the dashboard's next action once a baseline exists.
- **Study plan** page with an optional exam date, which stays in the browser:
  - the earliest day every readiness check could be met, from the rules and a realistic daily pace;
  - a daily question target;
  - an honest warning when the exam is too close, or when the held-out bank can't supply enough independent battles.
- **Accelerated mode** raises the daily quest to the plan's target, up to 40 questions. It never shortens review intervals, skips delayed retrieval or lowers the mastery gate.
- **Misconception journal:**
  - lists every missed first attempt, confident errors first, with your notes;
  - an entry resolves only after an unassisted correct answer on the same problem type (or concept) on a later day;
  - entries can also be marked resolved by hand;
  - boss answers stay hidden.
- **Dashboard additions:**
  - today's summary: questions, accuracy, new questions, concepts that moved up or slipped, reviews due tomorrow;
  - a plan card;
  - a **backup reminder** when there is real progress and no export in 7 days (SB-07);
  - a notice when a baseline was saved under the pre-2.1.0 codes C1–C6, which are now ignored (SB-04).

### Added: content (D465 0.2.0 → 0.3.0)
- 66 new practice questions (3 per concept) and 44 new held-out questions (2 per concept): **203 practice, 96 held-out**. (The content commit message says 48 held-out; the correct number is 44.)
- **Free-recall (18) and code-writing (9)** typed-answer formats (SB-06). Code answers ignore spacing outside strings and quote style, and are case-sensitive for R.
- **7 new generators** for thinner concepts: JOIN row counts, cleaning with TRIM/UPPER, subquery comparisons, LEFT/RIGHT/MID/LEN, pivot cells, CONVERT, and NA handling in R. That makes 16 generators.
- Every new numeric, text and code-output key is verified by execution:
  - SQL in SQLite;
  - R in real R;
  - spreadsheet formulas recomputed by an independent Python implementation.
- No WGU question was copied or paraphrased.

### Security and platform
- **WebR isolated (SB-08).** R now runs in `lab-runner.html`, a hidden same-origin frame with its own CSP. The main app's CSP drops `'unsafe-eval'`, `'wasm-unsafe-eval'` and the r-wasm.org hosts (`script-src 'self'`).
- **Cross-browser CI (SB-10).** GitHub Actions runs unit/content tests and the E2E suite in Chromium, Firefox and WebKit on every push.
  - Its first run found a real bug: long concept chips made the dashboard overflow on phones in Firefox and WebKit. Fixed; a plain 390 px window is now tested in every browser.

### Review findings not fully closed
- **SB-02 (depth):** 8–11 authored practice items per concept, not 15–20. 16 of 22 concepts have generators. The six without one are listed in `docs/CONTENT_GAPS.md`.
- **SB-03 (GoogleSQL):** still validated in SQLite. There is no BigQuery access without credentials and a billing project. Dialect-specific items are checked against the documentation and listed as such.
- **SB-09 (Drive):** see the Drive note in the deployment record.
- **SB-11:** the archived D361 quiz's predictable answer positions stay as archived; this was already documented in `docs/AUDIT.md`.

### Data
- Existing attempts, sessions, baselines and D361 data are unchanged.
- New optional fields: course `plan` and `journalResolved`; platform `lastExportAt` and `lastSeenRulesVersion`; boss-session version stamps. All are validated on load.
- **Readiness can go down** for learners whose two passes reused items. That is the intended correction, and the dashboard explains it.

### Rollback
Revert the 2.2.0 merge commit to return to 2.1.0 (`ad7e794`). The new stored fields are ignored by 2.1.0, so no data migration is needed. Reverting also restores the 2.1.0 CSP with `'unsafe-eval'`.

### Deployment record
- Pull request: https://github.com/Anthony-christiansen/Study-Buddy/pull/6
- Merge commit: `d1104fb96dc26a23a46124ba183be8de9c213b86`
- Pages run: success, https://github.com/Anthony-christiansen/Study-Buddy/actions/runs/47958536193
- Verification (2026-12-08):
  - 16 key live files hash-match `main`, and the footer shows v2.2.0;
  - E2E passes 83/83 against production (Chromium);
  - WebR passes 12/12 against production, with the plot check and no console errors.
- CI on the branch (run 47958232753): green in Chromium, Firefox and WebKit, 83/83 each.
- CI on the merge commit (run 47958540755): one WebKit check failed, "root loads active course dashboard". The same tree had passed on the branch. The cause was the test's fixed 500 ms wait on a cold start, not the app. The test now waits for the page heading; the fix is recorded in the follow-up commit.
- Drive: the three original documents are read-only for the connector (`canEdit: false`), so nothing in them was changed. The 2.1.0 and 2.2.0 entries are in a new addendum document in the same Study Buddy folder, ready to paste.

## [2.1.0] — 2026-12-07 — D465 aligned to the course's nine modules

### Why
The owner shared the WGU course outline (module titles for both parts) and their pre-assessment coaching report. The outline replaces the six guessed competencies. The report showed which topics the assessment covers, several of which the bank lacked. The report itself is private and is **not** stored in this repository; no WGU question was copied or paraphrased.

### Changed
- Competencies C1–C6 are replaced by the course's modules:

  | Part | Modules |
  |---|---|
  | Part 1: Analyze Data to Answer Questions | M1 Organize Data for More Effective Analysis · M2 Format and Adjust Data · M3 Aggregate Data for Analysis · M4 Perform Data Analysis |
  | Part 2: Data Analysis with R Programming | R1 Programming and Data Analytics · R2 Programming using RStudio · R3 Working with Data in R · R4 More about Visualizations, Aesthetics, and Annotations · R5 Documentation and Reports |

  The module titles are the course's own. Which concept belongs to which module is our mapping.
- D465 content version: 0.1.0-provisional → 0.2.0. The banner now reads "Unofficial practice content". Topic weights and the passing score are still unknown and not assumed.

### Added
- Four concepts with study cards:
  - data validation and unit conversion (M2);
  - programming languages for data work (R1);
  - RStudio, packages and coding practices (R2);
  - R Markdown output formats and sharing (R5).
- 46 practice and 10 held-out original questions, bringing the banks to 137 practice and 52 held-out.
  - New topics include: data validation, CONVERT, CONCAT_WS, CAST to DATETIME, table aliases, LEFT JOIN table order, absolute references, COUNTUNIQUE, COUNTIFS, MIN; typeof, operators, nested functions, sd, model bias, readxl; RStudio panes, CRAN, the tidyverse packages, hard-coding and file naming; annotate, geom_bar vs geom_col; code chunks, chunk options, YAML, knitting, dashboards, notebooks and report templates.
  - Practice gains a sort-vs-filter item and a pivot-table item.

### Verified
- `npm test`: 54/54. This includes the length-bias test, which caught 8 new questions whose correct answer stood out as the longest option; they were rewritten.
- R: 18 items and 60 generated variants pass in R 4.3.3.
- SQL/Sheets: 22/22. New numeric spreadsheet answers were checked by hand.
- E2E: 64/64.

### Data
- Attempts and progress are unaffected.
- Baseline levels saved under the old codes C1–C6 are ignored, so set your baseline again.

### Rollback
Revert the 2.1.0 merge commit.

### Deployment record
- Pull request: https://github.com/Anthony-christiansen/Study-Buddy/pull/4
- Merge commit: `99c41afe3f989da5a7e224f824da6edf4504d13a`
- Pages run: success, https://github.com/Anthony-christiansen/Study-Buddy/actions/runs/47911658814
- Verification (2026-12-07): live files hash-match `main`, and E2E passes 64/64 against production.

## [2.0.1] — 2026-12-07 — Startup race fix

### Fixed
- On a slow connection, opening a deep link, or changing pages while the app was still starting, could show "Something went wrong". The page rendered before `courses/registry.json` had loaded.
- Routes now wait for startup to finish, and only the latest navigation renders.
- Found by running the browser test suite against the live 2.0.0 site. A new E2E test delays the registry by 1.5 s and changes the hash during startup; it fails on 2.0.0 and passes on 2.0.1.

### Rollback
Revert the 2.0.1 merge commit to return to 2.0.0 (`58e5acf`). No stored data changes.

### Deployment record
- Pull request: https://github.com/Anthony-christiansen/Study-Buddy/pull/2
- Merge commit on `main`: `f6de38f48de2f15b7427374c91d8ca6f4eeea663`
- GitHub Actions "pages build and deployment": success, https://github.com/Anthony-christiansen/Study-Buddy/actions/runs/47895621450
- Verification (2026-12-07):
  - Live files hash-match `main`.
  - The E2E suite passes 64/64 against the production URL.
  - WebR labs pass 12/12 against production, with no console errors.
- The later commit that records this deployment changes only `CHANGELOG.md` and `data/releases.json`.

## [2.0.0] — 2026-12-07 — Multi-course platform, learning engine, D465 module

**Deployment:** see "Deployment record" below.

### Why
The site was a single-course page. The goal was a permanent platform that:
- holds many courses;
- schedules study using retrieval practice and spacing;
- separates engagement (XP) from evidence of learning (mastery);
- validates readiness on items never seen in practice.

### Added
- **Course platform**
  - Course registry (`courses/registry.json`) and course library with active, completed, archived and planned courses.
  - Isolated per-course storage (`studybuddy.course.<id>.v2`).
  - Course switching and completion trophies.
- **Learning engine** (`src/engine/`, pure and unit-tested)
  - Event-sourced attempt log.
  - Concept state machine: untested → needs work → developing → mastered, plus review due and lapse.
  - Mastery gate:
    - 5 distinct first-attempt variants
    - 2 days
    - ≥80% over the last 12
    - a delayed review
    - a transfer item
  - Spaced concept reviews (1/3/7/14/30 days).
  - Adaptive priority from baseline and evidence.
  - Interleaved daily quests (40% due, 40% weak, 20% transfer).
  - Readiness checklist (never a probability). All settings live in `config.js`, and some can be adjusted in Settings.
- **Study experience**
  - Dashboard that names the single next action.
  - Baseline entry for pre-assessment levels (stored locally).
  - Skill tree.
  - Concept study cards with stepwise worked examples.
  - Item feedback: confidence ratings; hints (recorded as assisted); corrective feedback with a rationale for every option; self-explanation prompts; "try an independent variant".
  - Sessions: daily quest, quick mission, focused practice and test-out; sessions resume after reload.
- **Gamification**
  - XP and levels with anti-farming rules (once per family per session, capped per session); XP never affects mastery.
  - Achievements, personal records, optional streaks with grace days (off by default), course trophies and cross-course history.
  - Boss battles: 20-item comprehensive forms from a held-out bank, stratified across concepts, with no feedback until submission and reuse disclosed.
- **D465 Data Applications (provisional content 0.1.0)**
  - 6 competencies and 18 concepts.
  - 91 practice items, 42 held-out items, 9 variant generators.
  - 6 in-browser R labs (WebR 0.6.1).
  - Every option carries a rationale. Answer order is seeded-shuffled. Content tests check length and position bias, and that the practice and held-out banks do not overlap.
- **Data safety**
  - Export/import (merge or replace), with automatic backups (newest 5) before import or restore.
  - Recovery from corrupted storage (the bad value is set aside, not deleted).
- **Tests and tools**
  - `npm test`: unit and content tests.
  - `tests/e2e/run.mjs`: Playwright end-to-end, regression, accessibility and security smoke tests.
  - `tests/e2e/webr.mjs`: R labs in Chromium.
  - `tools/`: verify R answers in real R 4.3.3, and SQL and spreadsheet answers in SQLite and Python.
- **Documentation:** `docs/` (audit, architecture, data model, learning science, content gaps, testing, rollback).

### Changed
- The D361 guide moved byte-for-byte to `courses/d361/legacy/`. Its stored progress (`studybuddy.d361.v1`) is untouched, and old links such as `/#task1` redirect to it.
- The root URL now opens the active course dashboard (D465).

### Fixed during development (found by tests before release)
- Clicking "Check answer" passed the click event in as the "skipped" flag, so every clicked answer would have been recorded as skipped and wrong. Found by the E2E suite; fixed and covered by a test.
- Boss forms could reuse seen held-out items while unseen ones remained. Unseen items are now used first (unit test added).
- The readiness "no gaps" check passed when no concept had been tested at all.
- WebR never started under the original CSP: Emscripten needs `'unsafe-eval'`. The CSP was updated, and startup now times out with a fallback message instead of hanging.
- Content errors found by executing answers in real R:
  - h.rb.02: key corrected to 160.
  - h.rdv.01: key corrected to 2.
  - p.rdv.03: now pulls a vector.
  - p.rtc.02: made runnable.
- Answer-length bias: the key was the longest option in 58% of items; distractors were rewritten, bringing it to 32%.
- Legacy deep links now redirect on in-page hash changes too.

### Known limitations
- D465 competencies are provisional. Official weights and cut score are unknown and not assumed. See `docs/CONTENT_GAPS.md`.
- 9 concepts have only 5 practice items and no generator. The held-out bank supports two non-overlapping boss forms.
- Progress is per browser. Use Export/Import to move between devices.
- The R Lab needs a first-time download of about 30 MB and a modern browser. The CSP includes `'unsafe-eval'` for WebR.
- The D361 quiz still has its original predictable answer position. It is archived verbatim by design.

### Rollback
See `docs/ROLLBACK.md`. v1 is preserved at branch `claude/rollback-d361-v1.0.0-baseline` (`d7b420d`). Browser data is unaffected in either direction.

### Deployment record
- Pull request: https://github.com/Anthony-christiansen/Study-Buddy/pull/1 (branch `claude/multi-course-platform-v2`)
- Merge commit on `main`: `58e5acf66abad0bf4b6cc15d6689556e41c33378`
- GitHub Actions "pages build and deployment": success, https://github.com/Anthony-christiansen/Study-Buddy/actions/runs/47894747870
- Verification (2026-12-07):
  - Live files hash-match `main`, including the three archived D361 files.
  - The E2E suite passes 63/63 against the production URL.
  - WebR labs pass 12/12 against production.

## [1.0.0] — 2026-12-01 — D361 Business Simulation study guide
- Commit `d7b420d`, deployed by GitHub Pages from `main` (Actions "pages build and deployment", 2026-12-01).
- Single-page guide: course map, Q1–Q6 simulation playbook, Q7 exports, balanced scorecard, Task 1/Task 2 worksheets, citations, checklists, flashcards, quiz and glossary.
- Version number assigned retroactively in 2.0.0.
