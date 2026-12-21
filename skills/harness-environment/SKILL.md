---
name: harness-environment
description: >-
  Makes a project run from a fresh clone. Use before the final reply on any
  change that will be committed, to check that a fresh clone, installed the way
  the docs say, still starts: this folder can hold ignored files and installed
  packages that a clone lacks. Also use when installing or starting fails, when
  it works on one computer and not on another, or when a required variable,
  version or service is missing or undocumented.
---

# Harness Environment

The test is a fresh clone, not this folder, which already has everything installed.

## After a change: check a fresh clone

1. **Copy only what a clone gets**: the files `git ls-files -co --exclude-standard` lists, into a temporary folder. Do not copy or link `node_modules`, virtual environments, build output or local config.
2. **Install the way the docs say**, from the lockfile (`npm ci`, `pip install -r requirements.txt`, ...). Never reuse this folder's installed dependencies: a package still installed here but no longer declared only shows up in a real install.
3. **Start or build it with the documented commands and use the changed feature once.**
4. **If it fails, the fix is part of the change**: declare the missing dependency or remove its use, commit a safe default to a tracked config, or make the code create or skip what is missing, and write any new step in the README. `git status --short --ignored` lists what this folder has that a clone lacks. Delete the temporary folder afterwards.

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
