# Harness Engineering Skills

[![npm version](https://img.shields.io/npm/v/harness-skills.svg)](https://www.npmjs.com/package/harness-skills)
[![license](https://img.shields.io/npm/l/harness-skills.svg)](https://github.com/solanodz/harness-engineering-skills/blob/master/LICENSE)
[![CI](https://github.com/solanodz/harness-engineering-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/solanodz/harness-engineering-skills/actions/workflows/ci.yml)

Thirteen agent skills that change how a coding agent works in your repo: it proves a change works before calling it done, leaves pending work where the next session can find it, and fixes the repo when the same failure repeats. You install them once; each one loads on its own when a request matches it, and naming a skill also works.

Based on [Learn Harness Engineering](https://walkinglabs.github.io/learn-harness-engineering/) by Walking Labs.

## Quick start

```bash
npx harness-skills install
```

Then open a project and ask as you normally would. For example:

```
Set up this project so agents can work in it
```

Skills are installed for **Cursor**, **Claude Code** and **Codex** by default (same `SKILL.md` format, different folders):

| Tool | Global path | Project path |
|------|-------------|--------------|
| Cursor | `~/.cursor/skills/` | `.cursor/skills/` |
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| Codex | `~/.codex/skills/` | `.agents/skills/` |

Nothing is copied into your project unless you run `create` (below).

## When you ask for… → the skill that loads

| You ask | Skill |
|---------|-------|
| "Set up this repo for AI agents" | [harness-scaffold](skills/harness-scaffold/) |
| "How ready is this repo for agents? What should I fix first?" | [harness-audit](skills/harness-audit/) |
| "Write an AGENTS.md" / "Our CLAUDE.md is too long" | [harness-instructions](skills/harness-instructions/) |
| "Agents keep editing the wrong folder" | [harness-repo-knowledge](skills/harness-repo-knowledge/) |
| "Do the first two parts now, leave the rest for tomorrow" | [harness-state](skills/harness-state/) |
| "Leave the repo ready, I'm done for today" | [harness-lifecycle](skills/harness-lifecycle/) |
| "It works on my machine but not on a fresh clone" | [harness-environment](skills/harness-environment/) |
| "Build login, billing and the admin panel" | [harness-scope](skills/harness-scope/) |
| "Fix this bug" (when no test covers it) | [harness-verification](skills/harness-verification/) |
| "Add a field to the signup form" (when tests use fakes) | [harness-e2e](skills/harness-e2e/) |
| "Review what you just wrote before we merge" | [harness-evaluator](skills/harness-evaluator/) |
| "This failed twice the same way" | [harness-diagnose](skills/harness-diagnose/) |
| "The job finished but nothing happened, and there is no error" | [harness-observability](skills/harness-observability/) |

`npx harness-skills list` prints what each skill does, read from its `SKILL.md`.

## What was tested

Claude Code with Claude Sonnet 5.5, on small projects, 2026-12-17. Each case gave a request that named no skill, and compared these skills with version 1.9.0.

| What | Before | Now |
|------|--------|-----|
| Matching skill used without being named (12 cases) | 3 of 12 (1.9.0) | 9 of 12 |
| Work left for later: a fresh clone could finish it | — | 3 of 3 |
| Second session on that work | 95 s, $0.37 (1.9.0, skill named) | about 52 s, $0.21 (not named) |
| New field on a server: a test that starts the real server was added | 0 of 2 (1.9.0 and a first draft) | 3 of 3 |

Where a skill changed the result:

- **harness-audit** broke the code on purpose and showed the tests still passed.
- **harness-scaffold** wrote 3 files with 15 lines of instructions and a check proven to fail on broken code.
- **harness-diagnose** also made the build refuse to overwrite hand edits, where 1.9.0 only had the test report them.
- **harness-evaluator** loaded in 1 of 2 runs; that run found a real hole (an invalid payment amount removed the limit), at about 3× the time.

Where it did not: on these small cases, **harness-verification**, **harness-instructions**, **harness-repo-knowledge**, **harness-scope**, **harness-lifecycle** and **harness-observability** gave the same result as the model alone. **harness-environment** was changed after that round and not measured again.

Not tested: Cursor, Codex, other models, large repos.

## Add a check to a project (optional)

```bash
cd your-project
npx harness-skills create --target .
```

`create` writes a short `AGENTS.md` and an `init.sh` that runs the project's own test, lint and build commands. If it finds no test command, it writes nothing and says so. Add `--tracking` for an empty `feature_list.json` and `progress.md`.

Then break something on purpose and run `./init.sh`: it should fail.

```bash
npx harness-skills validate --target . --run
```

`validate` checks that the commands and paths named in `AGENTS.md` exist, that the check command runs something and stops on failure, and that no template text is left. With `--run` it also runs the check.

## Install options

| Goal | Command |
|------|---------|
| Default (interactive, all tools) | `npx harness-skills install` |
| Skip prompts | `npx harness-skills install --yes` |
| One tool | `npx harness-skills install --ide claude` (or `cursor`, `codex`) |
| This repo only | `npx harness-skills install --project` |
| Some skills | `npx harness-skills install --skills harness-scaffold,harness-audit` |
| From GitHub | `npx github:solanodz/harness-engineering-skills install` |

**Update skills**

```bash
npx harness-skills@latest update
```

`install` keeps skills that are already there. `update` replaces those that are older than the package, keeps any you edited (add `--force` to replace them too), and adds none you did not install. `npx harness-skills status` shows each skill as up to date, older, edited locally or not installed.

**Remove skills**

```bash
npx harness-skills uninstall
```

Removes only this package's skills (`harness-*`); other skills in the same folder stay. It takes the same `--project`, `--ide`, `--skills` and `--yes` options.

Legacy package name: `harness-engineering-skills` (still works).

## CLI reference

| Command | What it does |
|---------|--------------|
| `install` | Copy the skills into Cursor, Claude Code and/or Codex |
| `update` | Replace installed skills that are older than this version |
| `status` | Show the version and state of each installed skill |
| `uninstall` | Remove this package's skills |
| `create` | Write `AGENTS.md` and `init.sh` in a project (`--tracking` adds tracking files) |
| `validate` | Check what `AGENTS.md` names and the check command (`--run` runs it, `--json` for machines) |
| `report` | The validate result as an HTML page |
| `list` | Show the skills |

`npx harness-skills help` lists every option.

## For contributors

```bash
git clone https://github.com/solanodz/harness-engineering-skills.git
cd harness-engineering-skills
./init.sh
```

`./init.sh` runs everything CI runs: the skill lint, `node --test "test/*.test.mjs"` (Node 22), installs into a temporary folder, `create` and `validate --run` on a fixture project, and `npm pack --dry-run`. Planned changes are written as specs in [docs/specs/](docs/specs/) before they are built. Publishing: see [.github/PUBLISHING.md](.github/PUBLISHING.md).

### Troubleshooting

**`Permission denied` when running `npx harness-skills` inside this repo**

From this repo's root, npm may run the local package instead of the published one. Use one of these:

```bash
npm run dev:install
node scripts/cli.mjs install
npx harness-skills@latest install
```

## Learn more

- [Learn Harness Engineering](https://walkinglabs.github.io/learn-harness-engineering/)
- [OpenAI: Harness engineering](https://openai.com/index/harness-engineering/)
- [Anthropic: Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)

## License

MIT — adapted from [walkinglabs/learn-harness-engineering](https://github.com/walkinglabs/learn-harness-engineering).
