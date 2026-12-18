---
name: harness-lifecycle
description: >-
  Starts and closes a work session with the repo in a known state. Use when the
  user wraps up for the day or asks to leave the repo ready, when a session
  starts on top of failing checks or someone's uncommitted changes, or when
  init.sh needs to be written.
---

# Harness Lifecycle

The next session should be able to trust what it finds.

## Starting on top of something unclear

1. Look at `git status`, the last commits and any notes (`progress.md`, `TODO.md`).
2. Run the project's checks before editing.
3. If there are changes you did not make or checks that already fail, tell the user what you found. Keep those changes: do not discard, stash or commit them without their agreement.

## Closing

1. **Run the checks.** Fix what this session broke. If something stays broken, record what fails, since when, and what is known about the cause.
2. **Review every changed and untracked file.** Remove your own debug output and temporary files. If you are not sure who made a file, ask and leave it.
3. **Write down what is pending** in the repo: follow `harness-state` if it is available, otherwise list it in `progress.md` in the user's own words.
4. **Commit** only if the user asked for it or the project's rules say so. Otherwise say what is uncommitted and suggest a message.
5. **Stop what you started**: servers, watchers, containers.

Report in a few lines: what works, what does not, what is pending, what is uncommitted.

## init.sh

One command that answers "is this repo healthy?". Use the project's existing one if there is one.

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm ci
npm test
echo "Ready. Start the app with: npm run dev"
```

Adapt the commands to the project and run it before finishing. It stops at the first failure, can be run twice safely, and does not leave a server running.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lessons 06 and 12: initialization as its own phase, and clean state after every session.
