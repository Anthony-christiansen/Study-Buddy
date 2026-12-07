# Audit of Study Buddy v1 (D361), before the v2 platform work

Audit date: 2026-12-07. Audited commit: `d7b420d` ("Build D361 study guide: sim playbook, Task 1/2 worksheets, practice"), the commit that was live on GitHub Pages.

## How it was deployed
- GitHub Pages, "Deploy from a branch": `main`, folder `/`. There is no build step. The `pages build and deployment` workflow run for `d7b420d` succeeded on 2026-12-01.
- The live site at https://anthony-christiansen.github.io/Study-Buddy/ was fetched on 2026-12-07 and matched the files at `d7b420d` byte for byte.
- The GitHub Pages settings API was not readable from the work session (HTTP 403), so the settings above come from the Actions run history, not from the settings page.

## What v1 contained
Three files: `index.html`, `app.js` and `styles.css`. There was no framework and no dependencies, apart from Google Fonts loaded from fonts.googleapis.com.

| Area | Contents |
|---|---|
| Course map | D361 Business Simulation overview and task order |
| Simulation playbook | Quarter-by-quarter (Q1–Q6) guidance in collapsible `<details id="q-N">` blocks; Q7 export steps |
| Balanced scorecard | Explanation and worksheet |
| Task 1 / Task 2 | Rubric guides with worksheet fields |
| Citations | APA reference helpers |
| Checklists | 67 checkboxes (submission and simulation steps) |
| Notes | 53 saved text fields |
| Practice | 13-question quiz, 23 flashcards, glossary |

### Stored data
One localStorage key, `studybuddy.d361.v1`, holds a JSON object:

| Field | Meaning |
|---|---|
| `checks` | id → boolean, for each checkbox |
| `fields` | id → string, for each text field |
| `log` | the simulation decision log, as `{q, d}` entries |
| `route` | the recorded simulation path |

### Deep links
Section links use plain hashes, for example `#task1`, `#task2` and `#q-3`.

## Findings
1. **Predictable quiz key (content quality).** In 11 of the 13 quiz questions the correct answer is in the second position. v2 leaves this as it was, because the D361 guide is archived verbatim. The D465 banks in v2 have automated tests against position and length bias.
2. **No version or release record.** v2 adds `CHANGELOG.md` and `data/releases.json`, and assigns v1.0.0 retroactively to `d7b420d`.
3. **Single-course structure.** All content and storage are D361-specific. v2 adds a course registry.
4. **Third-party font request.** Google Fonts is requested on every load. It is kept in the archived guide; the v2 shell uses system fonts.
5. **No automated tests.** v2 adds unit, content, end-to-end and R/SQL verification suites.
6. **Accessibility and errors.** No console errors were seen. The page uses semantic headings and labelled inputs.

## How v1 is preserved in v2
- `index.html`, `app.js` and `styles.css` were moved with `git mv` to `courses/d361/legacy/` and are byte-identical. The E2E suite checks their SHA-256:
  - `index.html`: `75b37be2…cdd3`
  - `app.js`: `5069bcef…489f`
  - `styles.css`: `5d04dbd8…0d5f`
- The storage key `studybuddy.d361.v1` is never written by the v2 platform, except when the user confirms a "replace" import or a backup restore. The legacy page reads and writes it as before, and both share the same origin, so existing progress appears without migration.
- Old links such as `/#task1` and `/#q-3` redirect to the same anchor in the archived guide.
