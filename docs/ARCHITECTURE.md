# Architecture (v2)

Study Buddy is a static site served by GitHub Pages from `main`. There is no build step, no server and no paid service.

```
index.html                 Shell: CSP, nav, <main>, loads src/main.js (ES modules)
lab-runner.html            Hidden same-origin frame that runs WebR, with its own CSP (2.2.0)
assets/app.css             Shell styles (system fonts, dark theme, reduced-motion aware)
src/
  main.js                  Hash router (#/...) and navigation; forwards legacy #anchors to the D361 archive
  legacy-redirect.js       Runs before main.js so old D361 deep links never flash the new shell
  app/state.js             App object: registry, config, per-course data access, derivation cache
  core/storage.js          Namespaced localStorage store, export/import/merge, backups, corruption recovery
  core/content.js          Item normalisation, seeded option order, generated-variant pool
  engine/                  Pure functions, no DOM: unit-tested in Node
    config.js              Every tunable number (mastery gate, spacing, XP, readiness), their allowed
                           ranges (CONFIG_RULES), and the engine rules version/history
    model.js               Attempt annotation, concept state machine, mastery gate
    selector.js            Priority ranking, daily quest builder, interleaving, boss form builder
    scoring.js             Answer checking (mc, multi, numeric with tolerance, text)
    xp.js                  XP ledger and levels (derived; never feeds mastery)
    readiness.js           Readiness checklist (never a probability); evaluateBossSessions decides which
                           boss passes are independent evidence (rules v2, 2.2.0)
    plan.js                Exam-date plan, daily summary, misconception journal (2.2.0)
    achievements.js        Badges, records, optional streaks with grace days
    rng.js, dates.js       Seeded RNG (mulberry32) and local-day arithmetic
  ui/                      Views built with a tiny h() helper (textContent only, never innerHTML)
    views.js               Dashboard, baseline, skill tree, concept card, history, library, profile,
                           settings, releases, method, study plan, misconception journal
    session.js             Quest / quick mission / focus / test-out / diagnostic runner with resume
    boss.js                Held-out boss battles
    item.js                Item renderer and keyboard handling
    lab.js                 In-browser R labs
    webr.js                postMessage client for the R runner frame (2.2.0; before that it loaded WebR itself)
    lectures.js            Lecture hub, lecture page with transcript, mini-player, dashboard/concept cards (2.3.0)
  lecture/                 Lecture Mode (2.3.0); see docs/LECTURE_MODE.md
    text.js                Spoken segments, word counts, durations, speaking rates (150/187.5/225 WPM), text hashes
    model.js               Catalog, course order, playlists, progress, completion, exposure, capped XP, storage merge
    player.js              One app-wide player: recorded MP3 engine + device-voice engine, Media Session, resume
  lab-runner.js            Runs inside lab-runner.html: loads WebR 0.6.1 from webr.r-wasm.org and answers
                           init / install / run requests from the parent page only
courses/
  registry.json            Course registry (see below)
  d361/legacy/             Archived v1 guide, byte-identical
  d465/                    course.js (competencies, concepts, study cards), practice.js (+ practice-2.js),
                           assessment.js (+ assessment-2.js, held out), generators.js, labs.js,
                           lectures/ (index.js + module files; audio/ with MP3 per chapter and manifest.json, 2.3.0)
data/releases.json         In-app release history
tests/                     unit/, content/, e2e/
tools/                     Content verification in real R, SQLite and Python; lecture segment export and
                           offline audio builder (lectures-export.mjs, lectures_build_audio.py, 2.3.0)
```

## Course registry
`courses/registry.json` lists every course with its `id`, `code`, `title`, `status` (`active`, `completed`, `archived` or `planned`) and `kind`:
- `engine` courses load a manifest module. This is how D465 is loaded.
- `legacy` courses are links to an archived standalone page. This is how D361 is loaded.

The root route opens the dashboard of the course marked active in the user's own platform data. Until the user chooses, that is the first registry course with `"status": "active"`. Adding a course needs only a folder of data modules and a registry entry.

## Data flow
Every answer is appended as an **attempt event** to the course's own storage key. Everything else is derived from the event log on each render:
- concept states and mastery
- due reviews
- XP and levels
- achievements
- readiness

No derived number is ever stored, so a rule change in `config.js` applies to past evidence as well, and export/import only has to move events.

Because of that, rule changes are versioned (2.2.0): `RULES_VERSION` and `RULES_HISTORY` in `config.js` say what changed and when; boss sessions store the `rulesVersion` and `contentVersion` they were taken under; the dashboard explains a change once to a learner whose results it affects; and the Method page lists the history.

External changes (2.6.0): an import or a restore calls `app.afterExternalChange()`, which re-reads the platform record, drops cached course content and lecture catalogs, maps any old-narrator places the imported data brought, and has a paused player re-read its place. Another tab's settings are adopted on the `storage` event, and only one tab plays lectures at a time (`BroadcastChannel`).

User settings are validated on every read (`mergeConfig` with `CONFIG_RULES`): unknown keys, wrong types, out-of-range numbers and impossible combinations (due + weak shares above 1, an accuracy window smaller than the variants required, non-increasing review intervals) fall back to the defaults, and the Settings form refuses them.

## Security
- A Content-Security-Policy `<meta>` tag on the app shell (2.2.0):
  - `script-src 'self'` only: no `'unsafe-eval'`, no `'wasm-unsafe-eval'`, no `'unsafe-inline'`, no third-party script hosts;
  - `worker-src 'none'`, `connect-src 'self'`, `frame-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`.
- **WebR isolation.** WebR's Emscripten runtime needs `eval`/`new Function` and WebAssembly compilation (confirmed in Chromium: without `'unsafe-eval'`, `webR.init()` never resolves). Until 2.1.0 the whole app therefore allowed `'unsafe-eval'`. Since 2.2.0 WebR runs only in `lab-runner.html`, a hidden same-origin frame whose own CSP allows those and the r-wasm.org hosts, and which renders no learner or stored content. The app sends it `{id, op, args}` messages; both sides check `event.origin` and `event.source`. Plots come back as transferred `ImageBitmap`s.
  - Residual risk: the runner frame is same-origin (not `sandbox`ed), because an opaque-origin frame would need CORS for its own module script and would complicate WebR's worker. Script that already runs in the main page could reach into it; the gain is that the main page itself no longer offers `eval` to injected strings.
- All text is inserted with `textContent`; the repository contains no `innerHTML`.
- Imported files are size-limited, schema-checked, and merged with a backup taken first.
- No credentials, analytics or tracking. Data never leaves the browser except through a user-initiated export.

## Lecture Mode (2.3.0)

Lecture Mode is a platform feature: a course opts in with `banks.lectures` in its manifest, and the
collection is loaded on demand (`app.lectures(id)`). Content, playback, progress and UI are separate
layers (`courses/<id>/lectures/`, `src/lecture/player.js`, `src/lecture/model.js`, `src/ui/lectures.js`).
One player instance (`app.player`) lives for the whole session, so playback continues across route
changes and is shown in the persistent mini-player (`#miniplayer`, outside `<main>`). Recorded audio is
served from the same origin (`default-src 'self'` covers media); the CSP is unchanged. Full contract:
`docs/LECTURE_MODE.md`.
