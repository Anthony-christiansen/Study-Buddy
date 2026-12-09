# Study Buddy

A free, static, multi-course study platform built on retrieval practice, spaced review and held-out assessment, with a game layer that never inflates evidence of learning.

**Live site:** https://anthony-christiansen.github.io/Study-Buddy/

| Course | Status | Where |
|---|---|---|
| D465 Data Applications | Active (unofficial practice content, aligned to the course modules) | Root of the site |
| D361 Business Simulation | Archived, unchanged since v1 | [`courses/d361/legacy/`](https://anthony-christiansen.github.io/Study-Buddy/courses/d361/legacy/index.html). Old `/#task1`-style links redirect there, and saved notes carry over |
| D469, D471 | Planned (titles to be confirmed) | No content yet |

## How it works
- **Study loop:** baseline → daily quest (due reviews, weak areas, mixed transfer) → feedback on every option → spaced reviews → held-out boss battles.
- **Mastery is evidence-based.** It needs several distinct first-attempt variants across days, a delayed review and a transfer item. XP, streaks and badges are kept separate and cannot raise mastery.
- **Readiness is a checklist, not a probability.**
- **Lecture Mode:** 31 spoken lectures for D465 (every module and concept), about 2 hours at 150 words per minute, playable at 1×, 1.25× or 1.5×. Recorded audio is used where available, otherwise your device's voice. Listening is tracked as exposure and earns a little capped XP; it never counts as mastery or readiness. See [docs/LECTURE_MODE.md](docs/LECTURE_MODE.md).
- **Your data stays in your browser.** Use Settings → Export to back it up or move it to another device.

The in-app **Method** page shows the exact rules in use. **Releases** shows the version history.

## Run locally
```bash
npm run serve
```
Then open http://localhost:8765/. No build step or dependencies are needed.

## Test
```bash
npm test
```
```bash
node tests/e2e/run.mjs
```
```bash
node tests/e2e/webr.mjs
```
```bash
node tests/e2e/lectures.mjs
```
```bash
node tests/e2e/lectures-ux.mjs
```
```bash
node tests/e2e/audit.mjs
```
```bash
node tests/e2e/a11y.mjs
```
The `tests/e2e` scripts need `npm run serve` running and Chromium with Playwright; `a11y.mjs` also needs `axe-core` (`npm i -g axe-core@4`). See [docs/TESTING.md](docs/TESTING.md).

## Add a course
1. Create `courses/<id>/course.js` (competencies, concepts, study cards), `practice.js`, `assessment.js` (held out, never shown in practice), and optionally `generators.js`, `labs.js` and `lectures/index.js` (see [docs/LECTURE_MODE.md](docs/LECTURE_MODE.md)).
2. Add an entry to `courses/registry.json`.
3. Run `npm test`. The content tests check item schema, option rationales, answer-key bias and practice/held-out separation.

## Documentation
- [CHANGELOG.md](CHANGELOG.md): versions, fixes, limitations, deployment record
- [docs/AUDIT.md](docs/AUDIT.md): audit of the v1 site and how it was preserved
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATA_MODEL.md](docs/DATA_MODEL.md)
- [docs/LEARNING_SCIENCE.md](docs/LEARNING_SCIENCE.md): the evidence behind each feature
- [docs/LECTURE_MODE.md](docs/LECTURE_MODE.md): Lecture Mode specification
- [docs/CONTENT_GAPS.md](docs/CONTENT_GAPS.md): what D465 still needs
- [docs/TESTING.md](docs/TESTING.md), [docs/ROLLBACK.md](docs/ROLLBACK.md)

## Content notice
All questions are original practice material, written from public course resources and vendor documentation. They are not official WGU assessment items, and scores here do not predict official results.
