# Changelog

All notable changes to Study Buddy. Versions follow [Semantic Versioning](https://semver.org/). The in-app release history lives in `data/releases.json`.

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
