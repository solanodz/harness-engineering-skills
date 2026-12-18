# Spec 3: update installed skills

Feature: feat-011. Independent of specs 1 and 2.

## Problem

`install` skips every skill that is already there (`scripts/lib/install-skills.mjs`: if `SKILL.md` exists and `--force` is not set, skip). Seen on 2026-12-17:

- A skill folder was replaced with old text, then `install --yes` ran again: 13 of 13 skipped, old text still there, exit 0, and the box said "Ready to use in your IDE".
- Nothing records which version is installed, so neither the user nor the CLI can tell old from new.
- `npx harness-skills@latest install`, which the publishing guide gives as the way to verify a release, changes nothing for anyone who installed before.

## What changes

1. **Each installed skill carries a stamp.** `install` and `update` write `.harness-skills.json` in the skill folder: the package version, and a hash of the files as installed.
2. **New command `update`.** For each destination (same `--ide`, `--project`, `--global`, `--dest` flags as `install`), it replaces every skill from this package that is already installed and differs from the packaged one. It does not add skills that were not installed. It prints one line per skill: `updated 1.9.0 → 2.0.0`, `up to date`, or `kept (edited locally)`.
3. **Local edits are kept.** When the files no longer match the stamp's hash, the user edited the skill: `update` leaves it and says so. `update --force` replaces it.
4. **Folders with no stamp** were installed before this change. `update` replaces them, because running `update` is the user asking for that. It prints `updated (version unknown) → 2.0.0`.
5. **`install` tells the truth.** It still does not overwrite. When it skips skills that differ from the packaged ones, it ends with: `N skills are older than this version. Run: npx harness-skills@latest update`. The "Ready to use" box counts only what is current. In interactive mode it asks `Update N skills? (Y/n)` instead.
6. **New command `status`.** Per tool: each skill, the installed version and its state (`up to date`, `older`, `edited locally`, `not installed`). `--json` for scripts. Exits 0.

## Stays the same

- `install --force` overwrites everything, as today.
- `uninstall` removes whole skill folders, so the stamp goes with them.
- Skills in the same folder that are not from this package are never read or changed.

## Tests

`test/update.test.mjs`. Every case uses `--dest` on a temp folder.

| Case | Expected |
|------|----------|
| Fresh `install` | Every skill folder has `.harness-skills.json` with the version from `package.json`. |
| Replace one `SKILL.md` with old text and delete its stamp, then `install --yes` | File unchanged. Output has the "older than this version" line. Exit 0. |
| Same folder, then `update --yes` | `SKILL.md` is byte-identical to the packaged one. A stamp exists. |
| Edit a `SKILL.md` and keep its stamp, then `update --yes` | File unchanged. Output names the skill as `kept (edited locally)`. |
| Same folder, `update --yes --force` | File replaced. |
| Install only two skills, then `update --yes` | Still two skill folders. |
| `status --json` after a fresh install | Every skill `up to date`. After the edit case, that skill is `edited locally`. |
| A folder `my-own-skill/` in the destination | Untouched by `install`, `update`, `uninstall`. Not listed by `status`. |
| `uninstall --yes` | Skill folders gone, including stamps. |

## Files

- `scripts/lib/install-skills.mjs`: stamp, compare, update.
- `scripts/lib/prompt-install.mjs`: summary text and the update question.
- `scripts/cli.mjs`: `update` and `status` commands, help.
- `init.sh`: `test -f` on a stamp after the install step.
- `.github/PUBLISHING.md`: "Verify after publish" uses `update`.
- `README.md` "Update skills" section: left for spec 5.

## Decide before starting

1. **`update` replaces folders that have no stamp.** Recommended: yes. Everyone who installed 1.9.0 or earlier is in that state, and the alternative sends them back to `--force`.
2. **`update` does not add skills that were not installed.** Recommended: yes, and print them as `not installed` so new skills are visible.

## Found while building (2026-12-17)

- `install --force` and `update` delete the skill folder before copying. Copying over it left files that a newer version had dropped, and those would also break the edit check.
- `update` lists skills that are not installed on one line instead of one line each: with 13 skills the list buried the ones that changed.
- A skill with no stamp whose files already match the package is reported `up to date`, and `update` adds the stamp to it.
- Tried on a copy of the 13 skills installed from 1.9.0 in `~/.claude/skills`: all 13 reported `older`, `update` replaced them, and afterwards every folder matched `skills/` in the repo. The real folder was not touched.
- Until the version is bumped, `update` says `→ 1.9.0`, because the version comes from `package.json`.

