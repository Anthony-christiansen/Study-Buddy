# Data model and storage

All data is stored in the browser's `localStorage` for this site's origin. Nothing is sent to a server.

| Key | Owner | Contents |
|---|---|---|
| `studybuddy.d361.v1` | Archived D361 guide | v1 format (`checks`, `fields`, `log`, `route`); never written by the platform except by a "replace" import or a backup restore the user confirms |
| `studybuddy.platform.v2` | Platform | active course, settings overrides, recorded course completions (trophies) |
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
  baseline: { levels: { C1: "weak" | "approaching" | "competent" | "strong" | "unknown" }, overall, takenOn, notes, updatedAt },
  notes: [{ attemptId, text, ts }],   // self-explanations
  activeSession: null | Plan, // for resume after reload
  activeBoss: null | BossForm,
  labs: {},                  // reserved for lab state
  completion: null           // reserved; completions are recorded in platform data (completions[courseId])
}
```

### Attempt
```js
{
  id, courseId, itemId, itemVersion,
  variantKey,   // authored id or generator#seed
  family,       // problem family: XP awarded at most once per family per session
  concept,
  role,         // "practice" | "transfer" | "assessment"
  mode,         // quest | quick | focus | testout | boss | lab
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

## Export / import
- **Export** writes a JSON file containing every `studybuddy.*` key.
- **Import** has two modes:
  - **merge** (default): unions attempts and sessions by id, keeps the newer baseline, and never overwrites a differing legacy D361 value (it reports a conflict instead).
  - **replace**: restores exactly.

Both take an automatic backup first. Re-importing the same file changes nothing.
