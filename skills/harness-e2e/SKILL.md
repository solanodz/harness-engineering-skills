---
name: harness-e2e
description: >-
  Starts the real app to check a change, instead of trusting tests alone. Use
  before saying that a change to something users reach through a server, page,
  command or job works, even a one-line change, and when adding a field,
  endpoint or option. Also use when the existing tests use fakes, or when unit
  tests pass but the app is broken.
---

# Harness E2E

Mocks agree with whoever wrote them. Bugs between parts appear only when the real parts run together.

## Steps

1. **Trace the path.** Follow the new or changed data from where it enters to where the user sees it again. Read every layer on the way, including the ones the tests mock: validation, mapping, storage, serialization.
2. **Run it once for real.** Start the app the way users do and use the changed part. For a server, the script that comes with this skill does it in one command:

   ```bash
   node <this skill's folder>/scripts/run-real.mjs --start "npm start" --url http://localhost:8080/the/changed/page --expect "text the change should show"
   ```

   It refuses to run if something already answers on that address (an old server would still run the code from before your edit), and stops the app afterwards. For a CLI or a build, run the real command on a real input. Read the result back through the app, not from a variable, and put the command and what it showed in your reply. If the result does not show your change, find what the app actually loads (a built copy such as `dist/`, a cache, an installed package) before changing more code.
3. **Automate that one path.** Write one test that:
   - starts the real app, on a free port if it is a server;
   - uses real storage in a temporary place;
   - fakes only services outside the project, such as payments or email;
   - checks what the user would see, then cleans up.
4. **Include it in the normal check command**, so it runs without anyone remembering it. If it is too slow for that, give it its own command and name it in `AGENTS.md` or the README.
5. **Confirm it catches the break.** Disconnect one layer, see the test fail, then reconnect it.

One test per user path is enough. Leave variations and edge cases to unit tests.

Use the test tool the project already has. Ask before adding a browser or another large dependency.

## When it fails

Make the message say where to look: `POST /orders saved the order, but GET /orders/1 returned no note`, instead of `expected undefined to equal "x"`.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 10: why end-to-end testing changes results.
