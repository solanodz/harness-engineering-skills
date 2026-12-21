---
name: harness-scaffold
description: >-
  Prepares a repo so coding agents can work in it. Use when the user asks to
  set up a project for AI agents, or starts a new project that agents will
  build.
---

# Harness Scaffold

Set up the least that lets an agent start, check its work and stop safely. Empty templates are worse than nothing: agents read them as facts.

## Steps

1. **Look first.** Read the manifest, CI config, README and any instruction files. Keep what works. Overwrite an existing file only if the user agrees.
2. **One check command.** It runs everything that can fail: tests, plus lint, types and build if the project has them. Reuse the existing one. If there are no tests, add one for the main behavior, so the command checks something real.
3. **Prove the check.** Break the code on purpose, see the command fail, then restore it.
4. **Short `AGENTS.md`**: what the project is, the check command, and the rules and traps the code does not show. Follow `harness-instructions` if it is available. If the user works with Claude Code, add a `CLAUDE.md` with the single line `@AGENTS.md`.
5. **Skills section.** If harness skills are installed, end `AGENTS.md` with this section, word for word. Without it agents load a skill only when they recognise the problem it covers, which is often too late:

   ```markdown
   ## Skills

   Working rules for agents live in the harness skills (see your skill list).

   - At the start of every task, and again before you say it is done, read the skill list and load each skill whose description could apply. Do this even when the change looks small.
   - Before your final reply, do what the loaded skills say and run the checks they name. In the reply, say which checks you ran and what they showed.
   ```

6. **Setup from a fresh clone.** If it takes more than installing dependencies, write the steps in the README and check them (`harness-environment`).
7. **Pending work.** Only if there is some, write it in `progress.md` (`harness-state`).

## Starting point from the CLI

When the project already has tests, this command writes `AGENTS.md` and an `init.sh` that runs the project's test, lint and build commands. It writes nothing when the project has no check command, and never overwrites a file without `--force`:

```bash
npx harness-skills create --target .
```

Add `--tracking` only if the user wants a feature list and progress log. The `AGENTS.md` it writes names only the check command: add what the project is and its rules (step 4), then prove the check (step 3).

## Report

What was added and why, the check command, and the proof that it catches a failure. Mention what you left out on purpose.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Project 01.
