---
name: harness-instructions
description: >-
  Writes or trims AGENTS.md / CLAUDE.md so every line earns its place. Use when
  creating or editing either file, when it has grown long or outdated, or when
  agents ignore it or keep asking the same things about the project.
---

# Harness Instructions

Agents read this file in every session. A line that repeats what the code already shows costs attention and goes stale.

## What belongs

Keep a line only if an agent would get something wrong without it and could not find it quickly by looking:

- **Commands that work**, with the flags or order that are not obvious.
- **Rules the code does not show**: "prices are in cents", "never edit `dist/`, it is generated".
- **Traps**: what looks right and is not, and what to do instead.
- **Pointers**: which document to read, and when.
- **The skills section**, if harness skills are installed. Keep it word for word, even when trimming: without it agents load a skill only when they recognise the problem it covers.

  ```markdown
  ## Skills

  Working rules for agents live in the harness skills (see your skill list).

  - At the start of every task, and again before you say it is done, read the skill list and load each skill whose description could apply. Do this even when the change looks small.
  - Before your final reply, do what the loaded skills say and run the checks they name. In the reply, say which checks you ran and what they showed.
  ```

Leave out the folder tree, the list of dependencies, general advice such as "write clean code", and project history.

## Steps

1. Read the existing instruction files, manifest, CI config, README and recent commits. Look for rules people had to repeat or fix.
2. **Run every command before writing it.** If the docs and reality disagree, write what works and tell the user about the difference.
3. Write or trim the file. Aim for under 60 lines. Move long detail into `docs/` and leave one line saying when to read it.
4. Turn vague rules into checkable ones: "handle errors properly" becomes "API errors go through `sendError()` in `src/errors.js`".
5. When trimming, show the user any rule you removed that was not a duplicate or wrong.

Keep one source. Put the content in `AGENTS.md`. If the project also uses Claude Code, make `CLAUDE.md` a single line, `@AGENTS.md`. If only `CLAUDE.md` exists, keep using it.

## Shape

```markdown
# Project name
One sentence: what it does and for whom.

## Commands
- Check everything: `...`
- Run one test: `...`

## Rules
- ...

## Read when needed
- Changing payments: `docs/payments.md`
```

Drop any section that would be empty.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lessons 03 and 04: the repository as the source of truth, and why a giant instruction file fails.
