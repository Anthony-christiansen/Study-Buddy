# Testing

All suites run without paid services. The table shows results for release 2.6.0 (2026-12-15) where a row was rerun, otherwise for 2.5.0 (2026-12-09); earlier results are kept under "History". Local runs use `npm run serve` (`tools/serve.mjs`, which supports HTTP range requests like GitHub Pages; Python's `http.server` does not, and audio cannot be seeked against it).

| Suite | Command | What it checks | Result (2.5.0) |
|---|---|---|---|
| Unit | `npm test` (part 1) | Mastery gate and 14 edge cases (sparse evidence, assisted answers, repeated variants, same-session retries, lapses, out-of-order imports, interval cap, misconception clearing); spacing; selector, interleaving, quest mix and fill, adaptive difficulty, boss forms; XP anti-farming; readiness and boss-battle independence (reuse, family overlap, form size, same day); config validation (ranges, types, unknown keys, cross-field rules); study plan, daily summary, misconception journal; storage; **Lecture Mode** (rates and durations, segments, spoken-text rules, course order, playlists, completion and the 60% heard rule, lecture XP caps, separation from mastery, listening storage sanitize/merge/import, lecture status rule) | 131/131 pass (`npm test` total; 2.5.0 adds listening coverage, remaining time, sanitize/merge of the new fields, save-failure notices, narrator default and place mapping) |
| Content | `npm test` (part 2) | Schema and unique IDs; formats incl. free-recall and code-writing; every option has a rationale; key position spread; answer-length bias limits; practice/held-out disjointness; coverage of every concept; generators; **every SQL generator variant and authored SQL item agrees with SQLite** (135 checks); typed answers pass their own checker; **lectures**: every concept and module covered, schema, spoken-text hygiene, no held-out stems, no official-content claims, and the audio manifest (text hashes current, measured rate within ±2 of 150 WPM, every file present; since 2.5.0 every chapter is Lily (`bf_lily`, en-gb) with the voice in its file name, the old-voice timings cover every lecture, and the spoken text has none of the known-mispronounced tokens) | included above |
| R answers | `node tools/verify-r.mjs` | Runs R-answer items and 15 seeds of each R generator in R 4.3.3 | 30 items + 75 variants pass; 7 multiple-choice items without an executable expectation skipped |
| Spreadsheets/arithmetic | `python3 tools/verify_generators.py` | Recomputes 40 seeds of each spreadsheet generator and every authored `sheetsCheck` item in independent Python | 133/133 |
| SQL/Sheets (older items) | `python3 tools/verify_sql_sheets.py` | Executes older SQL items in SQLite; re-implements spreadsheet formulas in Python | 22/22 |
| Labs (R) | `node tools/verify-labs.mjs` | Each lab's model solution passes its check and the starter fails, in native R | 6/6 (labs unchanged in 2.2.0) |
| End-to-end | `npm run serve` then `BROWSER=chromium node tests/e2e/run.mjs [url]` | See below | Chromium 83/83 locally and against production (2.5.0, merge `0f1cb4e`) |
| Cross-browser CI | `.github/workflows/ci.yml` (GitHub Actions, free for public repos) | Unit/content tests, spreadsheet verifier, and all three Lecture-and-core E2E suites (`run.mjs`, `lectures.mjs`, `lectures-ux.mjs`), served by `tools/serve.mjs` in Chromium, Firefox and WebKit on every push and pull request. Since 2.3.0 the runner gets a virtual PulseAudio sink, because Firefox cannot play media without an audio output device | Run 48412968944 on `f708759` (2.5.0): unit 131/131; Chromium 153, Firefox 155 and WebKit 26.6 each: 83/83 + lectures 36/36 + usability 53/53 + audit 15/15 + accessibility 12/12. Since 2.5.0 CI also runs `audit.mjs` and `a11y.mjs` (with `axe-core`) |
| Lecture Mode | `node tests/e2e/lectures.mjs [url]` | Hub, speed persistence, recorded-audio playback at 1×/1.25×/1.5× with measured WPM, transcript highlighting, pause and saved position, mini-player across navigation, Media Session metadata, skipping does not count as heard, reload and resume, completion, auto-advance, lecture XP and its same-day cap, mastery and readiness unchanged by listening, listening history, stale-audio fallback, device-voice engine, 390 px layout, console errors | Chromium 36/36 locally and against production (2.4.0, selectors updated for the new playlist); all three browsers in CI (below) |
| Lecture Mode usability | `node tests/e2e/lectures-ux.mjs [url]` | The 2.4.0 learner reports: Continue card details and first position on the page; one-tap lecture and chapter play; status marks (now, done, in progress, not started); playlist auto-expands and scrolls to the active chapter; scrubber drag (and that seeking is not counted as listening); back 15, forward 30, previous and next chapter; speed changes keep the place; switching A → B → A keeps each place; skip lecture does not complete it and keeps its place; refresh and close-and-reopen restore the exact place, paused, and one tap resumes; finishing clears the place and moves Continue on; iPhone 13 touch targets ≥ 44 px, five mini-player controls, no horizontal overflow; console errors | Chromium 53/53 locally and against production; all three browsers in CI (below) |
| Audit regressions (2.5.0) | `node tests/e2e/audit.mjs [url]` | One check per reproducible finding of the v2.4.0 audit: listening credit across a reopen (SB24-01) and not from replays (SB24-02); chapter navigation across lectures resumes saved places (SB24-03); a burst of navigation taps leaves the player and audio element agreeing (SB24-04); a failing device-voice sentence is retried, then skipped with a notice (SB24-05, fake speech engine); out-of-range chapter and past-end time (SB24-06); course time left matches recorded length minus saved places (SB24-07); a failed save is announced (SB24-12); every recording is Lily; an old-voice place is mapped and plays | Chromium 15/15 locally; all three browsers in CI. Run first against production 2.4.0, where 9 of the checks failed as the audit described (SB24-04 did not reproduce) |
| Audit regressions (2.6.0) | `node tests/e2e/audit-2.6.mjs [url]` | One or more checks per finding of the v2.5.0 audit: coverage kept when a lecture ends with chapters skipped, resume at the first unheard chapter, notice (SB25-01); an older backup does not resurrect a completed pass (SB25-02); a chapter played with timeupdate held back to every 10 s still counts, and a 50% seek stays under the heard rule (SB25-03); recorded ↔ device voice keeps the paragraph both ways and saves a recording-timeline place (SB25-04, fake speech engine); an imported pre-Lily backup is mapped without a reload (SB25-05); 3 bursts of 25 mixed taps incl. engine switches leave player, audio element and saved place agreeing (SB25-06); playlist length = recorded length (SB25-07); a setting changed in another tab survives this tab's autosave, and starting playback in one tab pauses the other (SB25-08); boss items recorded as seen when shown, abandon, fresh items next (SB25-09); lecture check 3–5 closed-book items on the lecture's concepts, offered on the lecture page (SB25-11) | Chromium 19/19 locally; Chromium, Firefox and WebKit 19/19 in CI (run 49707767486). Run first against unchanged 2.5.0 (`b121992`, served locally): 13 of 19 failed as the audit described; SB25-06's burst check passed there too (not reproducible, as in the 2.5.0 audit) |
| Unit (2.6.0) | `npm test` | Adds `tests/unit/audit-2.6.test.js`: incomplete-end place keeps coverage; merge drops a completed pass from either copy and keeps a new pass; multi-narrator mapping, deferred mapping when timings fail, 2.5.0 call style; playlist durations; stored-field validation; abandoned-battle exposure in readiness and form building | 144/144 |
| Accessibility scan (2.5.0, 2.6.0) | `node tests/e2e/a11y.mjs [url]` (needs `npm i -g axe-core@4`) | axe-core on dashboard, lectures, a lecture page, practice, settings and progress, and since 2.6.0 the lecture check and boss battle pages, at desktop and iPhone 13 size; fails on serious or critical violations | 2.6.0: 16/16 locally (Chromium) after fixing two older issues the new pages exposed: readiness icons with a prohibited `aria-label`, and option numbers at 4.49:1 contrast. 2.5.0: 12/12 locally and in all three browsers in CI. Found and fixed two issues: label-in-name on playlist buttons, keyboard access to scrolling code blocks |
| WebR in browser | `node tests/e2e/webr.mjs` | Each lab, solution and starter, run through the isolated `lab-runner.html` frame in Chromium, incl. package installs and a rendered ggplot | 12/12 + plot check, no console errors |

## End-to-end coverage (`tests/e2e/run.mjs`)
- **Regression (D361)**
  - The archived files are byte-identical by SHA-256.
  - Saved checkboxes and notes are restored from `studybuddy.d361.v1`.
  - Old `#task2` / `#q-3` deep links work.
  - Using the platform leaves the legacy key unchanged.
- **Functional**
  - The root loads the active course, with one primary "next" action.
  - Baseline saves, and the weakest competency moves to the top of the queue.
  - Daily quest:
    - length, family uniqueness, and no held-out items;
    - feedback, XP and option rationales;
    - self-explanation, independent variant, and hints recorded as assisted;
    - resume after reload, completion summary, and attempts persisted.
  - 40 repeats of one item do not produce mastery.
  - Boss battle:
    - 20 held-out items across at least 15 concepts, with no feedback before submit;
    - scoring, and readiness pass counting;
    - the results page and history table say whether each battle counts toward readiness;
    - sessions are stamped with the rules and content versions;
    - a second form uses only unseen items.
  - Diagnostic: one fresh authored item per non-Strong untested concept, no hint button.
  - Study plan: a too-close exam date is flagged; accelerated mode lengthens the quest (≤ 40).
  - Misconception journal lists missed first attempts.
  - Dashboard: daily summary; backup reminder appears with real progress and clears after export; a baseline under old C1–C6 codes shows a re-mapping notice; a rules-change notice shows once.
  - Settings refuse due + weak shares above 1.
  - Export, then import in a fresh browser; re-import is idempotent; an automatic backup is made.
  - Recovery from corrupted storage.
  - Library and planned-course labelling.
  - Slow start: a hash change during startup (registry delayed 1.5 s) renders the latest route without errors.
- **Security**
  - Hostile stored text renders inertly.
  - The CSP forbids inline script and plugins.
  - The main app's CSP contains no `unsafe-eval`, `wasm-unsafe-eval` or r-wasm.org host (WebR runs in `lab-runner.html`).
  - The code base contains no `innerHTML` (code review).
- **Accessibility (smoke)**
  - On 15 routes: exactly one `h1`, every field labelled, every control named.
  - The skip link is the first Tab stop.
  - Reduced-motion styles are honoured (CSS review).
  - Status chips use shape as well as colour.
- **Usability / mobile:** iPhone 13 viewport (and, since 2.2.0, a plain 390 px window), with no horizontal overflow on the dashboard or in sessions. On failure the check names the elements that overflow.

## Not covered by automation
- **Lecture Mode on real devices:** iPhone Safari, background playback with the screen locked, lock-screen and Bluetooth/car controls, and interruptions (calls, other audio apps). Automated tests cover Media Session metadata only, not whether the OS shows or honours it.
- Listening to the synthetic audio for pronunciation errors (no person listened end to end; speech-recognition models could not be downloaded). Since 2.5.0, technical terms are checked against Kokoro's phoneme output, and a content test guards the known fixes.
- Manual screen-reader pass (NVDA, VoiceOver).
- Real Safari on iOS/macOS and real phones. CI runs Playwright's WebKit and Firefox builds, which are close to, but not the same as, shipping Safari and Firefox.
- Colour contrast is now checked by axe-core (since 2.5.0) on six pages; other pages were reviewed by eye.
- Firefox and WebKit could not be run inside the Claude Code environment (only Chromium is installed and browser installs are not permitted), so those results come from CI only.
- Expert review of item content.

## History
- 2.6.0 (2026-12-15), local Chromium: unit and content 144/144; core 82/83 (the failure is the archived D361 page requesting Google Fonts, which the build sandbox blocks; not a product change); Lecture Mode 36/36; usability 53/53; 2.5.0 audit 15/15; 2.6.0 audit 19/19; accessibility 16/16. CI run 49707767486 on `8826773`: unit 144/144; Chromium 153, Firefox 155 and WebKit 26.6 each 83/83 + 36/36 + 53/53 + 15/15 + 19/19 + accessibility 16/16. Physical iPhone, Bluetooth, locked-screen playback and VoiceOver: not performed (no device available).
- 2.5.0 (2026-12-09): see the table above. Against production after merge `0f1cb4e` (Chromium): core 83/83, Lecture Mode 36/36, usability 53/53, audit 15/15, accessibility 12/12. Found while testing, before release: a missing variable in the chapter-end code (stopped completion and auto-advance); lectures completing part-way through their last chapter; one chapter whose old-voice recording the build script wrongly kept after an interrupted build; and three audit checks whose setup was wrong (seeded places overwritten by the player's own save, a near-end read taken after the chapter had ended, a notice read after it was cleared).
- 2.4.0 (2026-12-08): see the table above. Found while testing: Python's `http.server` (used by `npm run serve` before 2.4.0) does not answer HTTP range requests, so Chromium could not seek in the MP3s and restored places read 0:00. Production (GitHub Pages) answers 206 and was not affected; tests now use `tools/serve.mjs`.
- 2.3.0 (2026-12-08): `npm test` 113/113; E2E 83/83 and lectures 36/36 in Chromium locally and against production, and in Chromium, Firefox and WebKit in CI (run 47969402267).
- 2.3.0 CI found and fixed, before release: (1) the lectures hub was 464 px wide on a 390 px screen in WebKit, because WebKit lets a `<select>`'s long option text widen the page (fixed by clipping at the field); (2) in Firefox on a headless runner the audio failed with `MediaError 3: OnMediaSinkAudioError` (no audio output device). The player fell back to the device voice as designed; CI now provides a virtual sink. (3) A test reloaded the page during a dynamic import, which WebKit reports as an error; the test now waits for the page first.
- 2.2.0 (2026-12-08): `npm test` 90/90; E2E 83/83 in Chromium, Firefox and WebKit (CI run 47958232753).
- 2.1.0 (2026-12-07): `npm test` 54/54; R 18 items + 60 variants; SQL/Sheets 22/22; E2E 64/64 locally and against production; WebR 12/12. Chromium only.
- 2.0.0/2.0.1 (2026-12-07): E2E 64/64 (2.0.1 added the slow-start test); WebR 12/12. Chromium only.
