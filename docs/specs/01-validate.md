# Spec 1: validate reports facts

Feature: feat-009

## Problem

`validate` gives a score from 0 to 100 by searching for words such as "Startup Workflow" in five file names (`scoreHarness` in `scripts/lib/harness-utils.mjs`). Seen on 2026-12-17:

- `create` on an empty folder, then `validate`: 100/100. The folder had no code, five example features and an `init.sh` that only prints a message.
- A repo whose test cannot fail and whose `AGENTS.md` names a file that does not exist: 100/100.
- A repo set up the way `harness-scaffold` now recommends (short `AGENTS.md`, one check command, no tracking files) loses points for files it does not need.

## What changes

`validate` checks things a person can confirm by opening one file. It runs nothing unless asked.

Three groups replace the five subsystems:

**Instructions**
1. `AGENTS.md` or `CLAUDE.md` exists.
2. Every command it names exists: an `npm run x` has a script `x` in `package.json`, a `./file.sh` or `node path/file` has that file.
3. Every repo path it names exists.
4. No template text is left in it (see the list below).

**Check command**
1. One is found: `./init.sh`, then a `check`, `test` or `test:*` script in `package.json`, then the test command of the detected stack (for Python, only when test files exist). When none is found but `lint` or `build` exist, the evidence names them and says they do not catch wrong behavior.
2. It runs something real: more than `echo` lines and comments, and not npm's default `no test specified` script.
3. A failing step stops it: a shell script uses `set -e` or chains with `&&`. Skipped for a single command.
4. At least one test file exists. The search skips hidden folders and build output, and reads at most 1,000 files per folder, so a large data folder cannot hide the tests.
5. Only with `--run`: the command exits 0 in the target folder.

**Pending work** (the whole group is skipped when none of `progress.md`, `feature_list.json`, `session-handoff.md` exists)
1. No template text is left in those files.
2. `feature_list.json` parses, and every feature has an `id` and a `status`.
3. `AGENTS.md`, `CLAUDE.md` or the README names the file.

Rules:

- **Score** = checks passed ÷ checks that apply × 100. Skipped checks do not count for or against.
- **Cap**: when Check command 1 or 2 fails, the score cannot go above 49. Without a check that runs something, nothing else can be trusted.
- **Nothing to validate**: with no instruction file and no check command, print that, score 0, exit 1.
- **Each failed check prints its evidence**: the file, the line and the missing thing. Example: `AGENTS.md:6 names src/inventory/adjust.js, which does not exist`.
- **Unsure means skip.** One false alarm teaches people to ignore the report. A token is checked as a path only when all of these hold:
  - it has a `/`, and none of `@ : * < { ...`, spaces, or a leading `/`, `~` or `http`. Bare file names are not checked;
  - its first folder exists in the repo and is not build output or listed in `.gitignore`;
  - its line does not mention another place (`~/`, `/Users/`, `/home/`) or hedge (`if present`, `optional`, `for example`);
  - the words just before it are not about git (`branch`, `rama`, `checkout`, `origin`, `tag`).

  A path that exists under a subfolder passes: `tests/it/main.rs` can be a rule for every package. An npm command is not checked when `package.json` exists only in subfolders, as in a monorepo.
- **Template text** is any of: `[Completed item`, `[Current work item]`, `[Next action item]`, `YYYY-MM-DD`, `feat-XXX`, `Replace this placeholder`, `replace this line with`, `path/to/file`.
- **Every report ends with what was not checked**: `Not checked: whether a test fails when the code is wrong. Ask your agent to audit the repo (harness-audit).`

## Stays the same

- `validate --target DIR`, `--min-score` (default 70), `--json`, `--html`, and the `report` command.
- Exit 1 when the score is under the minimum.
- `overall` stays in the `--json` output. `subsystems` and `bottleneck` are replaced by `groups` and `notChecked`.

## Tests

`test/validate.test.mjs`, with fixtures in `test/fixtures/`:

| Fixture | What it is | Expected |
|---------|------------|----------|
| `created-empty/` | What today's `create` writes in an empty folder, committed as files | Score ≤ 49, exit 1. Output names the echo-only `init.sh` and the template text in `progress.md` and `feature_list.json`. |
| `stale-path/` | Real test, `AGENTS.md` names `src/inventory/adjust.js`, which is missing | Score under 100. Output contains `src/inventory/adjust.js` and the `Not checked` line. |
| `minimal/` | `AGENTS.md` of about 15 lines, `package.json` with a real `test` script, one test, no tracking files | Score 100, exit 0. Pending work shown as skipped. |
| `nothing/` | Empty folder | "Nothing to validate", score 0, exit 1. |
| this repo | — | Score ≥ 70. Zero failed checks that name a path or command that does exist. |

Also:

- `--run` on `minimal/` passes. On a copy with the code broken, Check command 5 fails and prints the command's exit code.
- `--json` parses and has `overall`, `groups`, `notChecked`.
- `report --output FILE` writes HTML that contains every failed check's evidence.

## Files

- `scripts/lib/assess-harness.mjs` (new): the checks, the text report and the HTML report.
- `scripts/lib/harness-utils.mjs`: remove `scoreHarness`, `loadHarnessFiles`, `formatScoreReport`, `htmlReport`.
- `scripts/lib/run-validate-harness.mjs`, `scripts/cli.mjs`: `--run`, new help text.
- `scripts/render-assessment-html.mjs`, `scripts/run-benchmark.mjs`: move to the new functions so they still load. Spec 4 decides whether they stay.
- `init.sh`: add `node --test "test/*.test.mjs"`. The step "create and validate harness in temp dir" validates a copy of `test/fixtures/minimal/` until spec 2 lands.
- `.github/workflows/publish-npm.yml`: its smoke test runs `create` on an empty folder and expects 70 or more. Point it at the same fixture, or publishing breaks.
- `skills/harness-audit/SKILL.md`: the sentence "It looks for files and wording only" becomes untrue. Reword it.
- `AGENTS.md`: the row "Five-subsystem score" in the verification table.

## Decide before starting

1. **Three groups instead of five subsystems.** Recommended: yes. The five came from the course's file set, which the skills no longer ask for.
2. **`--run` is off by default.** Recommended: yes, so `validate` never executes a project's code without being asked.

## Found while building (2026-12-17)

Run read-only on the 32 local projects that have `AGENTS.md` or `CLAUDE.md`. The first version raised four false alarms and missed two check commands. Each became a test, then a rule above:

- `npm run dev` on a line describing another folder (`~/…`).
- A git branch name whose first part was a real folder.
- `tests/it/main.rs`, a rule for every crate, read as a path from the root.
- Test files missed behind a hidden folder of 43,000 files, and behind a data folder of 42,000.
- A `test:e2e` script not taken as the check command.

After the fixes, the only paths still reported were missing in fact: `docs/adr` in five projects, and the test project's `src/inventory/adjust.js`.
