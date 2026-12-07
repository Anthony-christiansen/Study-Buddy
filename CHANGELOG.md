# Changelog

All notable changes to Study Buddy. Versions follow [Semantic Versioning](https://semver.org/). The in-app release history lives in `data/releases.json`.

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
