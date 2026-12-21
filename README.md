# Harness Engineering Skills

[![npm version](https://img.shields.io/npm/v/harness-skills.svg)](https://www.npmjs.com/package/harness-skills)
[![license](https://img.shields.io/npm/l/harness-skills.svg)](https://github.com/solanodz/harness-engineering-skills/blob/master/LICENSE)
[![CI](https://github.com/solanodz/harness-engineering-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/solanodz/harness-engineering-skills/actions/workflows/ci.yml)

Thirteen agent skills that change how a coding agent works in your repo: it proves a change works before calling it done, leaves pending work where the next session can find it, and fixes the repo when the same failure repeats. You install them once and add a short section to the project's AGENTS.md or CLAUDE.md that tells the agent to check them; naming a skill also works.

Based on [Learn Harness Engineering](https://walkinglabs.github.io/learn-harness-engineering/) by Walking Labs.

## Quick start

```bash
npx harness-skills install
```

Then add this to the project's `AGENTS.md` or `CLAUDE.md` (`install` prints it, and `create` writes it):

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

Measured on a test bench (not public yet), using Claude Code with Claude Sonnet 5.5, in December 2026. Each task is a real open-source repo (Shields.io, Eleventy) with a planted trap of the kind these skills are for: a session cut in half, tests that use fakes, an edit to the wrong copy, a fresh clone that does not start, an error that is swallowed. The prompt never names a skill or the trap. A hidden check decides pass or fail. 5 runs per task and setup, in a new container each time.

**Seven trap tasks, 35 runs per setup:**

| Setup | Passed |
|-------|--------|
| Nothing | 8 of 35 |
| Skills 2.0.0 installed | 15 of 35 |
| A 6-line generic CLAUDE.md, no skills | 27 of 35 |
| Skills 2.0.0 + the Skills section above | 32 of 35 |
| Skills 2.1.0 installed, no section | 17 of 35 |
| **Skills 2.1.0 + the Skills section** | **33 of 35** |

Installed alone, the skills beat nothing but lost to the generic CLAUDE.md. Reading the runs showed why: the agent loads a skill when it recognises the situation, and a trap is exactly what it does not recognise. The Skills section, which makes the agent check the list at the start and before it says it is done, closed that gap. On two control tasks without a trap, every setup passed; the section made runs cost more (median $0.11 against $0.08 on the smaller one).

**Two new trap tasks**, built after 2.1.0 was written, by agents that had not seen it, 10 runs per setup:

| Setup | Passed |
|-------|--------|
| Nothing | 1 of 10 |
| Skills 2.0.0 installed | 1 of 10 |
| Generic CLAUDE.md | 6 of 10 |
| Skills 2.1.0 + the Skills section | 5 of 10 |

- **An error swallowed by a try/catch:** 2.1.0 passed 5 of 5, against 1 of 5 for 2.0.0. The new rule in harness-observability (after the fix, bad input must still report the error) carried over to a trap it was not written for.
- **A dependency removed from package.json but still installed locally:** 2.1.0 passed 0 of 5. Its new quick check in harness-environment stopped when no git-ignored file looked used, so it never tried a real install. That check was replaced: it now always copies only tracked files, installs from the lockfile and starts the app. After the fix it passed 2 of 5 on that task; in the other 3 runs the agent loaded the skill and skipped the install. On the three fresh-clone tasks it passed 12 of 15, against 9 of 15 before the fix, which is not a significant difference. This fix was made after seeing the failure, so it is a fixed bug, not evidence that it generalises.

Not tested: Cursor, Codex, other models.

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
