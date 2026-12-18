---
name: harness-audit
description: >-
  Tests how well a repo supports coding agents and ranks what to fix first. Use
  when the user asks how ready a repo is for agents, wants its agent setup
  reviewed or scored, or does not know where to start improving it.
---

# Harness Audit

Files that exist prove little. Try what they promise.

## Steps

Work in a temporary copy of the repo, so nothing here changes.

1. **Fresh start.** Follow the written setup steps. Do they work without guessing?
2. **Commands.** Run each one named in `AGENTS.md`, `CLAUDE.md` and the README. Which fail or do nothing?
3. **The check catches mistakes.** Break an important behavior in the code and run the check command. Does it fail? Do this for two or three behaviors.
4. **Instructions match the code.** Compare each rule and path with the repo. Which are false, stale or too vague to follow?
5. **A new session can continue.** From the repo alone, can you tell what is pending and what comes next? If nothing is pending, skip this.

Delete the copy at the end.

For a quick first pass, run `npx harness-skills validate --target .`. It reports commands and paths in the instructions that do not exist, a check command that runs nothing or does not stop on failure, and leftover template text. It cannot tell whether a test fails when the code is wrong, so steps 3 and 4 above still decide the conclusion.

## Report

| Area | Result | Evidence |
|---|---|---|
| Setup | works / partly / fails | the command and what happened |
| Commands | | |
| Checks | | |
| Instructions | | |
| Continuity | | |

Then up to three fixes, the most valuable first. For each: what goes wrong today, the change, and the skill that does it if there is one (`harness-environment`, `harness-verification`, `harness-instructions`, `harness-state`).

Change nothing in the repo until the user picks what to fix.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 02: the five harness subsystems.
