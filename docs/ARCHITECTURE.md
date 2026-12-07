# Architecture (v2)

Study Buddy is a static site served by GitHub Pages from `main`. There is no build step, no server and no paid service.

```
index.html                 Shell: CSP, nav, <main>, loads src/main.js (ES modules)
assets/app.css             Shell styles (system fonts, dark theme, reduced-motion aware)
src/
  main.js                  Hash router (#/...) and navigation; forwards legacy #anchors to the D361 archive
  legacy-redirect.js       Runs before main.js so old D361 deep links never flash the new shell
  app/state.js             App object: registry, config, per-course data access, derivation cache
  core/storage.js          Namespaced localStorage store, export/import/merge, backups, corruption recovery
  core/content.js          Item normalisation, seeded option order, generated-variant pool
  engine/                  Pure functions, no DOM: unit-tested in Node
    config.js              Every tunable number (mastery gate, spacing, XP, readiness)
    model.js               Attempt annotation, concept state machine, mastery gate
    selector.js            Priority ranking, daily quest builder, interleaving, boss form builder
    scoring.js             Answer checking (mc, multi, numeric with tolerance, text)
    xp.js                  XP ledger and levels (derived; never feeds mastery)
    readiness.js           Readiness checklist (never a probability)
    achievements.js        Badges, records, optional streaks with grace days
    rng.js, dates.js       Seeded RNG (mulberry32) and local-day arithmetic
  ui/                      Views built with a tiny h() helper (textContent only, never innerHTML)
    views.js               Dashboard, baseline, skill tree, concept card, history, library, profile,
                           settings, releases, method
    session.js             Quest / quick mission / focus / test-out runner with resume
    boss.js                Held-out boss battles
    item.js                Item renderer and keyboard handling
    lab.js, webr.js        In-browser R labs (WebR 0.6.1 from webr.r-wasm.org)
courses/
  registry.json            Course registry (see below)
  d361/legacy/             Archived v1 guide, byte-identical
  d465/                    course.js (competencies, concepts, study cards), practice.js, assessment.js
                           (held out), generators.js, labs.js
data/releases.json         In-app release history
tests/                     unit/, content/, e2e/
tools/                     Content verification in real R, SQLite and Python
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

## Security
- A Content-Security-Policy `<meta>` tag:
  - allows scripts only from `'self'` and the pinned WebR CDN;
  - sets `object-src 'none'`, `base-uri 'self'` and `form-action 'none'`;
  - contains no `'unsafe-inline'`, so injected markup cannot run script.

  **Trade-off:** WebR's Emscripten runtime calls `eval`/`new Function` inside its worker, so the policy includes `'unsafe-eval'` and `'wasm-unsafe-eval'`, plus `blob:` workers. This was confirmed in Chromium: without `'unsafe-eval'`, `webR.init()` never resolves. The app never evaluates strings itself, so the remaining risk is limited to a script gadget in our own code or in the pinned WebR bundle. A future option is to move the R Lab into a sandboxed iframe with its own policy, so the main shell can drop `'unsafe-eval'`.
- All text is inserted with `textContent`; the repository contains no `innerHTML`.
- Imported files are size-limited, schema-checked, and merged with a backup taken first.
- No credentials, analytics or tracking. Data never leaves the browser except through a user-initiated export.
