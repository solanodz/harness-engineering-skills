---
name: harness-environment
description: >-
  Makes a project run from a fresh clone. Use before the final reply on any
  change that will be committed, as a quick check that nothing the project runs
  depends on files git ignores, which a fresh clone lacks. Also use when
  installing or starting fails, when it works on one computer and not on
  another, or when a required variable, version or service is missing or
  undocumented.
---

# Harness Environment

The test is a fresh clone, not this folder, which already has everything installed.

## After a change: quick check

1. `git status --short --ignored` lists files this folder has and a clone will not. Check whether the app, its build or its tests read any of them (a local config, a generated file, a build output). If none do, stop here.
2. If one does, copy the repo without ignored files to a temporary folder (`git ls-files -co --exclude-standard` lists what to copy), run the documented install and start or build commands there, and use the changed feature once.
3. If it fails, the fix is part of the change: commit a safe default to a tracked config, or make the code create or skip what is missing, and write any new step in the README. Delete the folder afterwards.

## Full setup

1. **Find what it needs** by reading the code, not only the docs:
   - runtime version: manifest, version file, CI config;
   - variables: search for where the code reads them (`process.env`, `os.environ`, `getenv`);
   - services: compose files, connection strings, ports;
   - generated files and migrations.
2. **Fix what is missing:**
   - Pin the runtime version where the stack expects it.
   - List every variable in `.env.example` with a comment: what it is for, required or optional, and a safe sample value. Leave secrets empty and say where to get them. If a secret only has to be random for local use, let the setup command generate it.
   - Make the app stop at startup with a message that names everything missing: `Missing DATABASE_URL. Copy .env.example to .env and fill it in.`
3. **Make setup one command**: an existing script if there is one, otherwise `init.sh`. It installs, checks variables and services, and runs the project's checks. It stops at the first problem, can be run twice safely, and does not leave a server running.
4. **Prove it on a fresh clone.** Copy the repo to a temporary folder without ignored files (`git ls-files -co --exclude-standard` lists what to copy), follow only the written steps there, and fix whatever fails. Delete the folder afterwards.
5. **Write the steps** in the README: the commands, in order, as tested.

Secret values stay out of the repo, the logs and the reply. If a real value is needed to continue, ask for it to be set locally.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 06: why initialization needs its own phase.
