# Repo map

## What this repo is

npm package `harness-skills`: agent skills + CLI for Cursor, Claude Code, and Codex.

## Where to look

| If you need… | Open |
|--------------|------|
| CLI entry | `scripts/cli.mjs` |
| Install / update / status / uninstall | `scripts/lib/install-skills.mjs`, `prompt-install.mjs`, `uninstall-skills.mjs` |
| IDE paths | `scripts/lib/ide-targets.mjs` |
| Skill labels and groups (summaries come from each `SKILL.md`) | `scripts/lib/skill-catalog.mjs` |
| Create harness | `scripts/lib/run-create-harness.mjs`, `harness-utils.mjs` |
| Validate checks and report | `scripts/lib/assess-harness.mjs` |
| Tests and fixture projects | `test/*.test.mjs`, `test/fixtures/` |
| Skill body | `skills/<name>/SKILL.md` |
| Templates `create` copies | `templates/` |
| CI / publish | `.github/workflows/ci.yml`, `publish-npm.yml` |
| Agent rules | `AGENTS.md` |
| Feature state | `feature_list.json`, `progress.md` |
| Specs for planned fixes | `docs/specs/` |

## Do not touch (unless the feature says so)

- Installed skill copies under `.cursor/`, `.claude/`, `.agents/`
- `node_modules/` (this package has none on purpose)

## How to load more

1. Read this map and `AGENTS.md` before a repo-wide search.
2. Open only the folder named for the job.
3. Skill details live in each `SKILL.md` — load on demand.
