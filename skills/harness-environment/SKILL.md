---
name: harness-environment
description: >-
  Makes a project run from a fresh clone. Use before the final reply on any
  change that will be committed, even one that touched no dependency or setup:
  its script installs a clean copy from the lockfile and starts it in one
  command, because this folder can hold ignored files and installed packages
  that a clone lacks. Also use when installing or starting fails, or when a
  required variable, version or service is missing or undocumented.
---

# Harness Environment

The test is a fresh clone, not this folder, which already has everything installed.

## After a change: check a fresh clone

Do this even when your change did not touch dependencies or setup: what breaks a clone is often something that was already there.

1. **Run the script that comes with this skill**, from the repo, with the documented start or build command and a URL of the feature you changed:

   ```bash
   node <this skill's folder>/scripts/fresh-clone.mjs --start "npm start" --url http://localhost:8080/the/changed/page
   ```

   It copies only what a clone gets (tracked and new unignored files), installs from the lockfile (`npm ci`, `pnpm`, `yarn`, `uv`, `pip -r`), starts the command there, requests the URL and stops it. Use `--expect "<text>"` to check the answer and `--install "<command>"` when the docs install another way. For a build or a CLI, leave out `--url`: the command must finish with exit code 0. Stop your own dev server first if it uses the same port.
2. **Without the script** (no Node), do the same by hand: copy the files `git ls-files -co --exclude-standard` lists to a temporary folder, install from the lockfile as the docs say, start it and use the changed feature once. Never reuse this folder's installed dependencies: a package still installed here but no longer declared only shows up in a real install.
3. **Put the result in your reply**: the command you ran and its last line (`FRESH CLONE: PASS` or `FAIL`).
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
