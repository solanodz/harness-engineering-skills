# Harness Engineering Skills

[![npm version](https://img.shields.io/npm/v/harness-skills.svg)](https://www.npmjs.com/package/harness-skills)
[![license](https://img.shields.io/npm/l/harness-skills.svg)](https://github.com/solanodz/harness-engineering-skills/blob/master/LICENSE)
[![CI](https://github.com/solanodz/harness-engineering-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/solanodz/harness-engineering-skills/actions/workflows/ci.yml)

Thirteen agent skills that change how a coding agent works in your repo: it proves a change works before calling it done, leaves pending work where the next session can find it, and fixes the repo when the same failure repeats. You install them once, and `install` offers to add a short section to your AGENTS.md or CLAUDE.md that tells the agent to check them; naming a skill also works.

Based on [Learn Harness Engineering](https://walkinglabs.github.io/learn-harness-engineering/) by Walking Labs.

## Quick start

```bash
npx harness-skills install
```

Say yes when it asks to add this section to your instruction file. Without prompts, use `npx harness-skills install --yes --section`:

```markdown
## Skills

Working rules for agents live in the harness skills (see your skill list).

- At the start of every task, and again before you say it is done, read the skill list and load each skill whose description could apply. Do this even when the change looks small.
- Before your final reply, do what the loaded skills say and run the checks they name. In the reply, say which checks you ran and what they showed.
```

Without it, a skill loads only when the agent already sees the problem it covers, and that is the case where it helps least (see [What was tested](#what-was-tested)).

Open the project and ask as you normally would. For example:

```
Set up this project so agents can work in it
```

Skills are installed for **Cursor**, **Claude Code** and **Codex** by default (same `SKILL.md` format, different folders):

| Tool | Global path | Project path |
|------|-------------|--------------|
| Cursor | `~/.cursor/skills/` | `.cursor/skills/` |
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| Codex | `~/.codex/skills/` | `.agents/skills/` |

The section goes in the file each tool reads, once, and the rest of the file is not touched:

| Tool | All projects | This repo only (`--project`) |
|------|--------------|------------------------------|
| Claude Code | `~/.claude/CLAUDE.md` | `CLAUDE.md`, or `AGENTS.md` if `CLAUDE.md` imports it or does not exist |
| Codex | `~/.codex/AGENTS.md` | `AGENTS.md` |
| Cursor | no file: add it to the rules in its settings | `AGENTS.md` |

`update` brings it to the current text, `status` says where it is missing, and `uninstall` removes it. A section you edited is kept.

Nothing is written to your project unless you install with `--project` or run `create` (below).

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

Measured on a test bench (not public yet), using Claude Code with Claude Sonnet 5.5, in December 2026. Each task is a real open-source repo (Shields.io, Eleventy) with a planted trap of the kind these skills are for: a session cut in half, an edit to the wrong copy, a fresh clone that does not start, an error that is swallowed. The prompt never names a skill or the trap, and a hidden check that runs the real program decides pass or fail. Every run is in a new container. The hypotheses were written down before each round.

**Final round: four new trap tasks, built in parallel with 2.2 by agents that never saw the skills. The skills were not changed after the tasks existed. 6 runs per task and setup.**

| Setup | Passed |
|-------|--------|
| The CLAUDE.md that Claude Code's `/init` writes for the repo | 1 of 24 |
| **The same CLAUDE.md + these skills + the Skills section** | **24 of 24** |
| Six generic lines written knowing the trap types, no skills | 21 of 24 |
| These skills + the Skills section, no other CLAUDE.md | 23 of 24 |

- A normal CLAUDE.md (commands, architecture, conventions) does not protect against these traps. Adding the skills to it took the agent from 1 to 24 of 24 (p < 0.001).
- Against six lines written by someone who already knew which traps were coming, the skills tie (23 against 21, not a significant difference). They give you that level without writing anything for your project.
- The cost: the agent checks its work, so each task takes longer and costs more, a median of $0.14–0.26 per task against $0.05–0.13, and up to 8 minutes against under 1 on the cut-session task.

**How it got there.** Version 2.0.0, installed without the Skills section, passed 15 of 35 runs on the first seven trap tasks, against 8 with nothing and 27 for the six generic lines. The runs showed why: the agent loads a skill when it recognises the situation, and a trap is what it does not recognise. The Skills section fixed that (32 of 35). In 2.2, harness-environment and harness-e2e ship scripts that do their check in one command (`fresh-clone.mjs`, `run-real.mjs`), because in earlier versions the agent loaded harness-environment and still skipped the fresh install. One change made along the way, a shortcut in harness-environment's check, made it worse on a new task (0 of 5) and was removed.

Not tested: Cursor, Codex, other models, other languages.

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
