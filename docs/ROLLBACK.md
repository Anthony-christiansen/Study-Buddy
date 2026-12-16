# Rollback

## Rollback points

| Point | Ref | Commit | What it restores |
|---|---|---|---|
| v1.0.0 (D361 only) | branch `claude/rollback-d361-v1.0.0-baseline` | `d7b420d` | The original single-page D361 guide at the site root |
| v2.0.0 | the merge commit of the v2 pull request on `main` | see CHANGELOG | The multi-course platform |
| v2.2.0 (before Lecture Mode) | `main` before pull request #8 | `649ea65` | Revert `2c764b4` (`git revert -m 1 2c764b4`) to remove Lecture Mode (2.3.0) |
| v2.3.0 (before the 2.4.0 usability release) | `main` before the 2.4.0 pull request | `2c764b4` | Revert the 2.4.0 merge commit `8d532bd` (`git revert -m 1 8d532bd`); 2.4.0 adds no new stored fields, so 2.3.0 reads its data unchanged |
| v2.5.0 (before the 2.6.0 audit release) | `main` before the 2.6.0 pull request | `b121992` | Revert the 2.6.0 merge commit (`git revert -m 1 <merge>`, recorded in CHANGELOG). 2.6.0 adds no audio |
| v2.4.0 (before the 2.5.0 audit release) | `main` before the 2.5.0 pull request | `f6e0b5c` | Revert the 2.5.0 merge commit `0f1cb4e` (`git revert -m 1 0f1cb4e`). This also restores the Heart (`af_heart`) audio |

A tag `v1.0.0-d361-baseline` is recommended, but it could not be pushed from the automated session, where tags are blocked. Create it once:

```bash
git tag v1.0.0-d361-baseline d7b420d && git push origin v1.0.0-d361-baseline
```

## Why browser data is safe in either direction
- The v1 guide stores its progress in `studybuddy.d361.v1`.
- v2 keeps that key untouched and stores its own data under separate `studybuddy.*.v2` keys.
- Rolling back to v1 leaves the v2 keys unused but present. Rolling forward again picks them up.
- Neither version deletes the other's data.
- 2.3.0 adds a `listening` field inside each course record and `settings.listen` in the platform record. 2.2.0 ignores both, so reverting 2.3.0 loses no attempts, mastery or readiness data; listening history reappears if 2.3.0 is restored.
- 2.4.0 uses the same `listening` record as 2.3.0 and adds no fields. Reverting it keeps every saved place and completion.
- 2.6.0 adds `shown` and `abandonedAt` to boss sessions and a `lecture` session kind. 2.5.0 ignores all three: it keeps the sessions, treats an abandoned battle as never finished, and shows lecture-check attempts as ordinary practice. 2.6.0 also drops malformed stored values on load; 2.5.0 would have kept them.
- 2.5.0 adds two fields inside `listening`: `cov` (the heard parts of each chapter) and `v` (the narrator a place was saved against). 2.4.0 drops both on load and keeps history, completions, speeds and places.
  - After a revert, places that 2.5.0 moved to Lily's timings are used as-is against the Heart audio, so they can be a few seconds off.
  - A partly heard chapter loses its coverage, so the listener re-earns that chapter's credit.

## Procedure: roll back production to v1
1. On GitHub, open a pull request from `claude/rollback-d361-v1.0.0-baseline` into `main`. Alternatively, run `git revert -m 1 <v2-merge-commit>` on a branch and open a PR.
2. Merge it. GitHub Pages redeploys `main` automatically, usually within about a minute.
3. Check that the **Actions → pages build and deployment** run is green and that https://anthony-christiansen.github.io/Study-Buddy/ shows the D361 guide with saved notes.
4. Record the rollback in `CHANGELOG.md` and in the Drive Master Change Log.

## Procedure: roll back a single bad v2 change
Revert that commit on a `claude/*` branch, open a PR, merge, and verify as above.

## Restoring a user's own data
Settings → **Backups** lists automatic snapshots taken before every import or restore; **Restore** brings one back, after taking a backup of the current state first. A user's exported JSON file can also be re-imported at any time.
