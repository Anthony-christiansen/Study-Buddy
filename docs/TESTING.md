# Testing

All suites run without paid services. Results recorded for releases 2.0.0 and 2.0.1 on 2026-12-07.

| Suite | Command | What it checks | Result |
|---|---|---|---|
| Unit | `npm test` (part 1) | Mastery gate; spacing; selector, interleaving and boss forms; XP anti-farming; readiness; achievements and streaks; scoring; seeded RNG; config validation; storage (export, import merge/replace, backups, corruption) | 54/54 pass (`npm test` total) |
| Content | `npm test` (part 2) | Schema and unique IDs; every option has a rationale; key position spread; answer-length bias limits; practice/held-out disjointness (stem and code); coverage of every concept; generators; SQL items agree with SQLite | included above |
| R answers | `node tools/verify-r.mjs` | Runs R-answer items and 15 seeds of each R generator in R 4.3.3 (dplyr 1.1.4, tidyr, tibble, ggplot2) | 14 items + 60 variants pass; 6 multiple-choice items without an executable expectation skipped |
| SQL/Sheets | `python3 tools/verify_sql_sheets.py` | Executes SQL items in SQLite; re-implements spreadsheet formulas in Python | 22/22 pass |
| Labs (R) | `node tools/verify-labs.mjs` | Each lab's model solution passes its check and the starter fails, in native R | 6/6 |
| End-to-end | `npm run serve` then `node tests/e2e/run.mjs [url]` | See below | 64/64 pass locally and against production |
| WebR in browser | `node tests/e2e/webr.mjs` | Each lab, solution and starter, run in WebR 0.6.1 in Chromium under the production CSP, including package installs | 12/12 pass, no console errors |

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
    - a second form uses only unseen items.
  - Export, then import in a fresh browser; re-import is idempotent; an automatic backup is made.
  - Recovery from corrupted storage.
  - Library and planned-course labelling.
  - Slow start: a hash change during startup (registry delayed 1.5 s) renders the latest route without errors.
- **Security**
  - Hostile stored text renders inertly.
  - The CSP forbids inline script and plugins.
  - The code base contains no `innerHTML` (code review).
- **Accessibility (smoke)**
  - On 13 routes: exactly one `h1`, every field labelled, every control named.
  - The skip link is the first Tab stop.
  - Reduced-motion styles are honoured (CSS review).
  - Status chips use shape as well as colour.
- **Usability / mobile:** iPhone 13 viewport, with no horizontal overflow on the dashboard or in sessions.

## Not covered by automation
- Manual screen-reader pass (NVDA, VoiceOver).
- Safari and Firefox runs. Only Chromium was automated.
- Expert review of item content.
