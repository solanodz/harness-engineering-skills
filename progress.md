# Session Progress Log

## Current State

**Last Updated:** 2026-12-21
**Active Feature:** feat-014 (branch `feat/bench-findings`, 2.1.0, not released): skills trigger at checkpoints, from harness-bench stage 1

### What's Done

- [x] feat-004 harness-environment (v1.8.0)
- [x] feat-005 harness-repo-knowledge (v1.9.0)
- [x] `./init.sh` pass; catalog shows Repo map
- [x] feat-007 harness-state: new description and shorter routine, tested (evidence in `feature_list.json`)
- [x] feat-008 the other 12 skills: self-contained, shorter, clear triggers
- [x] feat-009 validate reports facts instead of keywords (`scripts/lib/assess-harness.mjs`, tests in `test/`)
- [x] feat-010 create writes only AGENTS.md and a real init.sh; `--tracking` adds empty tracking files
- [x] feat-011 installed skills carry a version stamp; new `update` and `status` commands; install says when skills are older
- [x] feat-012 removed the broken benchmark script, the duplicate report script, 10 unused templates and the course notes
- [x] feat-013 README rewritten around requests and test results; `list` and the install picker read each skill's description

### What's Next

- feat-014: measure 2.1.0 on harness-bench (`~/personal-projects/harness-bench`, local) with the stage 1 tasks plus new trap tasks built after the change; then decide the always-on pointer (stage 1b) and update the README "What was tested" section with the numbers. Do not publish 2.1.0 before that.

- The five fixes in `docs/specs/` (feat-009 to feat-013) are done.
- Weak spots: harness-evaluator loaded in 1 of 2 runs; harness-scope is read but its one-at-a-time rule was not followed.
- Idea, not decided: merge harness-state and harness-lifecycle.
- No other open roadmap features. Next work is user-driven (maintenance, more skills, or launch).

## Blockers / Risks

- None

## Files Modified This Session

- See `session-handoff.md`

## Evidence of Completion

- [x] `./init.sh` — 51 tests pass, validate 100/100, npm pack 34 files

## 2026-12-21: 2.1.0 measured (feat-014)

- harness-bench stages 1c and 1d done; numbers are in README "What was tested".
- Pointer + 2.1.0: 33/35 on the seven stage 1 traps; held-out 5/10 (observability carried over 5/5, environment regressed and was fixed in 7fe32ad, then 2/5).
- Not done: publishing 2.1.0, pushing feat/bench-findings. Both wait for the owner's OK.
- Open: harness-environment is loaded but its fresh install is still skipped in 3 of 5 stale-deps runs.

## 2026-12-21: 2.2.0 measured

- harness-environment and harness-e2e ship scripts (fresh-clone.mjs, run-real.mjs); the Skills section asks for the checks in the reply.
- harness-bench stages 1e and 1f: /init CLAUDE.md alone 1/24, with 2.2 + Skills section 24/24 on four held-out tasks; tie with the targeted six-line CLAUDE.md. README "What was tested" has the numbers.
- The owner approved publishing 2.2.0. Merging feat/bench-findings to master publishes it.

## 2026-12-21: 2.3.0, install adds the Skills section (feat-015)

- Module: scripts/lib/skills-section.mjs. When templates/skills-pointer.md changes, add the old text to EARLIER_SECTIONS there, or update will treat it as edited by the user.
- Not handled: a CLAUDE.md in a folder above the project also makes Claude Code skip AGENTS.md.
- Not done: publishing 2.3.0 waits for the owner's OK. Next: 2.4, speed (stop full test suites from running several times per task).
