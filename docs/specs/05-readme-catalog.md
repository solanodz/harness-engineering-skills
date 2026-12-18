# Spec 5: README and catalog match the skills

Feature: feat-013. Do last: it describes what specs 1 to 4 leave behind.

## Problem

Seen on 2026-12-17:

- The README says 16 times to type "Use harness-…". In the tests of feat-007 and feat-008, 9 of 12 requests that named no skill loaded the right one.
- `scripts/lib/skill-catalog.mjs` keeps a hand-written one-line hint per skill. All 13 were written for the skills before the rewrite ("Pick up where the last session left off"). `list` and the install picker show them.
- After installing, the CLI prints `"Use harness-scaffold to set up this project"` and `"Use harness-audit and show me the score"`.
- The README says "audit scores your setup 0–100" and shows the old create flow ("replace the example features with real ones").
- The repo's own `session-handoff.md` still describes v1.9.0 as the current state.

## What changes

1. **The hint comes from the skill.** `list` and the install picker show the first sentence of the `description` in each `SKILL.md`. `skill-catalog.mjs` keeps only the short label and the group. One place to edit, so it cannot go stale.
2. **README, rewritten around what happens**:
   - What the package is, in two sentences. Skills load on their own when a request matches. Naming one also works.
   - A table "When you ask for… → the skill that loads", with requests as a person would type them. It replaces "Say this to your agent".
   - "What was tested": Claude Code with Claude Sonnet 5.5, small projects, and which skills changed the result. Cursor and Codex are install targets that have not been tested.
   - CLI reference with `update`, `status`, `create --tracking`, `validate --run`.
   - "Update skills" uses `update`.
   - For contributors: `node --test "test/*.test.mjs"`, and `docs/specs/`.
3. **The post-install message** gives two plain requests instead of "Use harness-…".
4. **`session-handoff.md` and `progress.md`** of this repo describe the state after the five fixes.

## Stays the same

- Install instructions, troubleshooting, license and course attribution.
- The skill folders and their names.

## Tests

`test/docs.test.mjs`:

| Case | Expected |
|------|----------|
| `list` output | For each skill, contains the first sentence of its `SKILL.md` description. |
| `skill-catalog.mjs` | Has an entry for every folder in `skills/`, and no entry without a folder. |
| README | Names every folder in `skills/`, and names no `harness-*` skill that does not exist. |
| README code blocks | Every `harness-skills <command>` and every `--flag` appears in the output of `cli.mjs help`. |
| README and post-install message | Zero matches for `Use harness-`. |
| Every relative link in README and `docs/` | Points to a file that exists. |

By hand, once: every number in the README has its source in the evidence of `feature_list.json`.

## Files

- `scripts/lib/skill-catalog.mjs`, `scripts/lib/prompt-install.mjs`, `scripts/cli.mjs` (`list`).
- `README.md`, `session-handoff.md`, `progress.md`, `docs/REPO_MAP.md`.

## Decide before starting

1. **Say in the README which skills did not change the result in tests.** Recommended: yes, in one short table. It is the reason to trust the rest.

## Done (2026-12-17)

- Decided: yes, the README names the skills that did not change results.
- Checked by hand against `feature_list.json` and the test notes: two rows first compared with the wrong baseline (the 95 s run had the skill named; the "0 of 2" included a draft of the new version). Each now says what it is compared with. `harness-environment` changed after its round and is listed as not measured again.
- The descriptions use YAML `>-`, so the summary reader must read the whole folded text, not the first line.
- `help` gained `list`, `update`, `status` and `help` examples: the README used them and help did not show them.

