# Spec 2: create writes only true things

Feature: feat-010. Do after spec 1.

## Problem

`create` copies templates full of example content (`scripts/lib/run-create-harness.mjs`). Seen on 2026-12-17 in an empty folder:

- `feature_list.json` with five invented features ("First User-Facing Feature", …).
- `progress.md` with 23 bracketed placeholders and the date `YYYY-MM-DD HH:MM`.
- `init.sh` whose only step is `echo "No package manifest detected; replace this line…"`. It exits 0.
- `AGENTS.md` of 68 lines that names `docs/ARCHITECTURE.md` and `docs/PRODUCT.md`, which do not exist, and describes the project as "Project harness for reliable agent-assisted development".

An agent reads these files as facts. The `harness-scaffold` skill already says the opposite: create the minimum, and prove the check.

## What changes

1. **No check command, no files.** When no command is detected and `--commands` is not given, `create` writes nothing, exits 1 and prints: `No check command found. Add a test, or pass --commands "your command".` A `package.json` whose `test` script is npm's default `no test specified` counts as no command.
2. **Default output is two files**: `AGENTS.md` (or `CLAUDE.md` with `--agent-file`) and `init.sh`.
3. **`AGENTS.md` is 30 lines or fewer** and holds only what `create` knows: the check command, the detected commands, and the rule "run the check before saying a change is done". No project description, no paths that do not exist, no reference to tracking files that were not written.
4. **`init.sh` runs the detected commands** with `set -e`. Its closing text names `feature_list.json` only when that file was written.
5. **`--tracking` adds `feature_list.json` and `progress.md`**, empty of examples: `{"features": []}`, and a `progress.md` with today's date, "Nothing pending" and the section headings. `AGENTS.md` then names both files. `session-handoff.md` is no longer written: `progress.md` covers it.
6. **The printed result ends with one next step**: `Next: break something on purpose and run ./init.sh. It should fail.`

## Stays the same

- Existing files are never overwritten without `--force`.
- `--target`, `--agent-file`, `--package-manager`, `--commands`, and stack detection.

## Tests

`test/create.test.mjs`. `test/fixtures/node-app/` is a small project with one function, one real test and a `test` script.

| Case | Expected |
|------|----------|
| Empty folder | Exit 1, the message above, zero files written. |
| `package.json` with npm's default test script | Same as empty folder. |
| Empty folder with `--commands "make check"` | Writes both files. `init.sh` runs `make check`. |
| Copy of `node-app/` | Writes `AGENTS.md` and `init.sh` only. `./init.sh` exits 0. |
| Same copy, with the function broken | `./init.sh` exits non-zero. |
| Same copy | `AGENTS.md` has 30 lines or fewer and none of the template text listed in spec 1. |
| Same copy, then `validate` | Score 100. |
| Copy of `node-app/` with `--tracking` | Also writes `feature_list.json` with zero features and `progress.md` with today's date. `validate` scores 100. |
| Folder that already has `AGENTS.md` | File unchanged, reported as skipped. With `--force`, replaced. |

## Files

- `scripts/lib/run-create-harness.mjs`, `scripts/lib/harness-utils.mjs` (`verificationCommands`, `initScriptFromCommands`), `scripts/cli.mjs` (help, `--tracking`).
- `templates/agents.md`, `templates/progress.md`, `templates/feature-list.json`: rewrite. `templates/session-handoff.md`: no longer used (removed in spec 4).
- `init.sh` and `.github/workflows/publish-npm.yml`: the create-then-validate step runs on a copy of `test/fixtures/node-app/`.
- `skills/harness-scaffold/SKILL.md`: the "Full set of tracking files" section names the new flag and drops "replace every example and placeholder".
- `README.md` section "Optional: add harness files to a project": left for spec 5.

## Decide before starting

1. **Tracking files only with `--tracking`.** Recommended: yes. The alternative is to keep writing them by default, but empty.
2. **Stop writing `session-handoff.md`.** Recommended: yes. This repo keeps its own.

## Found while building (2026-12-17)

Ran on copies of nine local projects, with their own instruction files left out. Each problem became a test first:

- A Python project with no tests got `python -m pytest`, which fails when it collects nothing, so its `init.sh` could never pass. Now `create` writes nothing there, and `validate` no longer counts pytest as a check command without test files.
- `progress.md` took the date in UTC, a day ahead in the evening in the Americas. It now uses the local date.
- `npm install` is added only when `package.json` lists dependencies.
- Not changed: `test:*` scripts (for example `test:e2e` with Playwright) are left out of `init.sh`, because they often need browsers or services. `validate` still finds them.

