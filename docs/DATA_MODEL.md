# Data model and storage

All data is stored in the browser's `localStorage` for this site's origin. Nothing is sent to a server.

| Key | Owner | Contents |
|---|---|---|
| `studybuddy.d361.v1` | Archived D361 guide | v1 format (`checks`, `fields`, `log`, `route`); never written by the platform except by a "replace" import or a backup restore the user confirms |
| `studybuddy.platform.v2` | Platform | active course, settings overrides, recorded course completions (trophies); since 2.2.0 also `lastExportAt` (backup reminder) and `lastSeenRulesVersion` (one-time rules-change notice); since 2.3.0 `settings.listen` (`rate` 1/1.25/1.5, `engine` auto/speech, `voiceURI`, `thinkPause` 0/5/10, `autoAdvance`, `speechCal` measured device-voice WPM per voice) and `lastListen` |
| `studybuddy.course.<id>.v2` | One per course | that course's attempts, sessions, baseline, notes, activeSession, activeBoss |
| `studybuddy.backup.<timestamp>` | Platform | automatic full snapshots before import or restore (newest 5 kept) |
| `studybuddy.corrupt.<key>.<timestamp>` | Platform | raw value of a key that failed to parse, kept aside instead of deleted |

## Course document (`studybuddy.course.<id>.v2`)

```js
{
  schema: 2,
  courseId: "d465",
  attempts: [Attempt],        // append-only evidence log
  sessions: [Session],        // quests, missions, boss battles
  baseline: { levels: { M1: "weak" | "approaching" | "competent" | "strong" | "unknown" }, overall, takenOn, notes, updatedAt },
                              // keys are competency ids; levels saved under pre-2.1.0 codes (C1–C6) are kept
                              // but ignored, and the dashboard asks the learner to re-enter them (2.2.0)
  notes: [{ attemptId, text, ts }],   // self-explanations
  activeSession: null | Plan, // for resume after reload (2.6.0: validated on load; malformed → null)
  activeBoss: null | BossForm, // 2.6.0: validated on load; BossForm.shown = item ids displayed so far
  labs: {},                  // reserved for lab state
  completion: null,          // reserved; completions are recorded in platform data (completions[courseId])
  plan: { examDate: "YYYY-MM-DD" | null, accelerated: boolean },  // 2.2.0, validated on load
  journalResolved: [attemptId], // 2.2.0: journal entries the learner marked resolved by hand
  listening: {                // 2.3.0 Lecture Mode: EXPOSURE only, never read by mastery or readiness
    events: [{ id, kind: "chapter" | "complete", lecId, ch?, ts, day, courseId, sec?, rate?, engine? }],
                              // append-only, capped at 20,000; a chapter event means >= 60% of it was played
    pos: { lecId, ch, t, seg, ts, playlist: { mode, key, ids: [lecId] } | null } | null,  // resume point
    perLecture: { [lecId]: { ch, t, seg, ts } }   // per-lecture resume points
  }
}
```

### Boss session (2.2.0 additions)
```js
{ id, kind: "boss", startedAt, completedAt, day, planned, answered, correct, score, byConcept, reused, durationMs,
  rulesVersion: 2,            // engine rules in force when it was taken (RULES_VERSION in config.js)
  contentVersion: "0.3.0" }   // course content version of the held-out bank used
```
**2.6.0 additions:** `shown: [itemId]`, the items displayed so far, written as each item is shown (before submission), and `abandonedAt` when the learner abandons the battle. Items in `shown` of a battle that was never submitted count as seen: later forms draw unseen items first, and readiness treats them as reused (SB25-09).

**Lecture check session (2.6.0):** `{ id, kind: "lecture", lecture: lecId, concept: null, ... }`. Its attempts have `mode: "lecture"` and are ordinary practice evidence.

**Validation on load (2.6.0):** baseline levels must be one of the five values; `overall`, `takenOn`, `notes` and `updatedAt` are type-checked; `notes` entries need `attemptId`, `text` and `ts`; `labs` entries must be objects; `activeSession` needs `id`, `kind`, `items` (strings) and an integer `index`; `activeBoss` needs `id`, `items`, `responses`, `startedAt` and an `index` inside `items`. Anything malformed is dropped, never trusted.

Whether a battle counts toward readiness is **derived, never stored** (`readiness.evaluateBossSessions`): from its own item record (boss attempts with that `sessionId`), the items of all earlier battles, and the problem families of the passes already counted. Battles taken before 2.2.0 have no version stamps and are evaluated under the current rules; the dashboard explains this once.
```

### Attempt
```js
{
  id, courseId, itemId, itemVersion,
  variantKey,   // authored id or generator#seed
  family,       // problem family: XP awarded at most once per family per session
  concept,
  role,         // "practice" | "transfer" | "assessment"
  mode,         // quest | quick | focus | testout | diagnostic | boss | lab
  sessionId, ts, day,         // day = local YYYY-MM-DD
  correct, assisted, confidence /* 1–3 | null */,
  response, difficulty, skipped?
}
```

`model.annotate()` adds derived flags without storing them:
- `firstEver`: first time this variant was ever seen
- `counting`: first attempt at this item in the session
- `practiceEvidence`: counting, not a boss attempt

The mastery gate counts only first-ever, unassisted, counting attempts. Same-session retries are kept for learning but are not counted as evidence.

## Item schema (content)
Every item has:
- a unique `id`: `d465.p.*` for practice, `d465.h.*` for held-out
- `concept`, `competency`, `family`, `role`, `difficulty` (1–4), `type`, `stem`, optional `code`
- the answer: `options` as `[text, correct, whyThisIsRightOrWrong]` for `mc`/`multi`, or `answer` (+ `tolerance`) for `numeric`/`text`
- `explanation`, `sourceRef`, `version`

Generators return the same shape, with `id = "gen.<name>#<seed>"`.

Optional verification specs (2.2.0), used only by tests and tools, never by the app:
- `sqlCheck: { create, insert, query, expect? }`: run in SQLite by the content tests
- `sheetsCheck: { fn, ... }`: recomputed in Python by `tools/verify_generators.py`
- `lang: "r"` with `code` and `answer` or `rExpect`: run in real R by `tools/verify-r.mjs`

Formats: concept-check, scenario, code-interpretation, debugging, output-prediction, applied, and since 2.2.0 free-recall and code-writing (typed answers; code-writing ignores spacing outside string literals and quote style, and is case-sensitive for R).

## Export / import
- **Export** writes a JSON file containing every `studybuddy.*` key.
- **Import** has two modes:
  - **merge** (default): unions attempts and sessions by id, keeps the newer baseline, and never overwrites a differing legacy D361 value (it reports a conflict instead).
  - **replace**: restores exactly.

Both take an automatic backup first. Re-importing the same file changes nothing.

## Listening data (2.3.0)

`listening` is validated on every load (`sanitizeListening`): malformed events, positions and
playlists are dropped, never trusted. A merge import unions events by id and keeps the newer position
(`mergeListening`), so listening history moves between devices with the normal export file. Lecture XP
is derived from `complete` events at read time (`lectureXp`), like all other XP. Data written by 2.3.0
is ignored by 2.2.0 (unknown fields are kept but unused), so rollback needs no migration.
