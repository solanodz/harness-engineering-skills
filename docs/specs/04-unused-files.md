# Spec 4: remove unused files

Feature: feat-012. Do after spec 2, which decides which templates `create` still reads.

## Problem

The published package has 52 files and 154.8 kB unpacked. Seen on 2026-12-17:

- `scripts/run-benchmark.mjs` crashes on start: it reads `evals/evals.json`, which was never in the repo.
- `scripts/render-assessment-html.mjs` does the same as the `report` command.
- `create` reads 4 of the 13 files in `templates/`. No script and no skill reads the other 9: `clean-state-checklist.md`, `env.example`, `environment-checklist.md`, `evaluator-rubric.md`, `failure-diagnosis.md`, `feature-list.schema.json`, `init.sh`, `repo-map.md`, `sprint-contract.md`. After spec 2, `session-handoff.md` joins them.
- No script and no skill reads `references/course/` (7 files, 39 of the 155 kB).
- `copyFileSafe` in `scripts/lib/harness-utils.mjs` has no caller.

Skills are installed as their own folder only, so none of these files reach a user's agent. They are weight in the package and wrong turns for whoever reads the repo.

## What changes

1. Delete the two scripts, the unused templates and `copyFileSafe`.
2. Delete `references/course/` and remove `references` from `files` in `package.json`. The README and each skill keep the link and the MIT attribution to the course.
3. Update every place that names a deleted file: `AGENTS.md` (Structure), `docs/REPO_MAP.md`, `README.md` (For contributors), `session-handoff.md`.

## Stays the same

- `scripts/create-harness.mjs` and `scripts/validate-harness.mjs`: `init.sh` and the docs call them.
- Every command of the CLI.

## Tests

`test/package.test.mjs`:

| Case | Expected |
|------|----------|
| Each file in `templates/` | Its name appears in a file under `scripts/lib/`. |
| Each `scripts/*.mjs` | Runs with `--help` and exits 0. |
| `npm pack --dry-run --json` | No path starts with `references/`. No deleted file is listed. Fewer than 40 files. |
| Each deleted file name | Appears nowhere in the repo outside `docs/specs/`. |
| `./init.sh` | Passes. |

## Files

- Deleted: listed under Problem.
- Edited: `package.json`, `scripts/lib/harness-utils.mjs`, `AGENTS.md`, `docs/REPO_MAP.md`, `README.md`, `session-handoff.md`.

## Decide before starting

1. **`references/course/`: delete, or keep in the repo and only stop publishing it.** Recommended: delete. Git history keeps it and the course is one link away. If the notes are still useful to you as reading material, choose "keep, stop publishing".
2. **Unused templates: delete, or move the useful ones into the skill that would use them.** Recommended: delete. The skills were rewritten with that content inline, and the tests ran without the templates.

## Done (2026-12-17)

- Decided: delete `references/course/` and the unused templates.
- `node scripts/cli.mjs --help` exited 1, because only the word `help` worked. The `--help` test found it; a leading flag is now read as an option.
- The test that names no deleted file checks full paths (`templates/init.sh`), not bare names: `init.sh` is still the name of this repo's own check.

