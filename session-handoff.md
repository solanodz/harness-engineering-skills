# Session Handoff

## Current Objective

- Goal: release 2.0.0 — rewritten skills (feat-007, feat-008) and the five CLI fixes in `docs/specs/` (feat-009 to feat-013)
- Current status: all built and verified locally; not committed, not versioned, not published
- Branch / commit: `master`, uncommitted

## Completed This Session

- [x] feat-007, feat-008: the 13 skills rewritten and tested with Claude Code
- [x] feat-009: `validate` checks named commands and paths and the check command; `--run`
- [x] feat-010: `create` writes only `AGENTS.md` and a real `init.sh`, or nothing; `--tracking`
- [x] feat-011: version stamp in installed skills; `update` and `status`
- [x] feat-012: unused scripts, templates and course notes removed (package 52 → 34 files)
- [x] feat-013: README rewritten; `list` reads each skill's description from `SKILL.md`

## Verification Evidence

| Check | Command | Result | Notes |
|---|---|---|---|
| Full pipeline | `./init.sh` | pass | lint, tests, install, create + validate --run, npm pack |
| Tests | `node --test "test/*.test.mjs"` | pass | 51 tests, fixtures in `test/fixtures/` |
| Validate this repo | `node scripts/validate-harness.mjs --target . --min-score 70` | pass | 100 |

## Decisions Made

- `create` writes nothing when no check command is found; tracking files only with `--tracking`; no `session-handoff.md` template
- `install` keeps existing skills and says when they are older; `update` replaces them, keeping local edits unless `--force`
- Course notes deleted (still in git history)
- The README says which skills did not change results in tests

## Blockers / Risks

- The version is still 1.9.0 in `package.json`; `update` prints `→ 1.9.0` until it is bumped
- Untested: Cursor, Codex, models other than Sonnet 5.5, large repos

## Next Session Startup

1. Read `AGENTS.md` and `docs/REPO_MAP.md`.
2. Read `feature_list.json` and `progress.md`.
3. Run `./init.sh` before editing.

## Recommended Next Step

- With the maintainer's OK: commit, bump to 2.0.0, publish, and say "run `npx harness-skills@latest update`" in the release notes
