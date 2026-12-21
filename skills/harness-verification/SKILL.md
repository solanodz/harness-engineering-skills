---
name: harness-verification
description: >-
  Proves a change works before it is reported as done. Use before the final
  reply on any change to behavior, even a small one that looks obviously right:
  run the real command, page or request and compare the output with what was
  asked. Also use when an earlier "done" turned out not to work, or when the
  project has no command that checks it. Not needed for docs-only changes.
---

# Harness Verification

"Done" means someone saw the behavior work, not that the code looks right.

## Steps

1. **Baseline.** Run the project's checks before editing. Note what already fails, so it is not mistaken for your change later.
2. **Reproduce.** For a bug, trigger it the way the user does: the same command, page or request. Keep the wrong output. If you cannot reproduce it, say so before changing code.
3. **Change it, then look for siblings.** Search for other places with the same logic or the same mistake. Fix those that cause the reported behavior, and mention the rest.
4. **Use it for real.** Repeat step 2 and compare. A passing unit test does not replace this. For a new behavior, run it the way the user will: the real command, page or request.
   - **If the output did not change, your edit is not what runs.** Look for a built or installed copy the entry point loads instead (`dist/`, `build/`, a cache, a package in `node_modules`), and for the command that rebuilds it. Rebuild, run again, and say in the reply that the copy must be rebuilt.
5. **Leave a test that can fail.** Add one for the behavior, then confirm it fails without your change: undo the change in the source by hand, run the test, put the change back.
6. **Run every check again** and compare with the baseline.

If the project has no check command, add one (`npm test`, `make check` or what the stack uses) and name it in the README or `AGENTS.md`.

## Report

Put these in the final reply, not in a new file:

- What was run and what it showed, including the before and after for a bug.
- What was **not** verified and why. For example: "not tested against the real payment provider".

Fix a failing check at its cause. If a check, threshold or test itself is wrong, say so and leave that decision to the user.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 09: why agents declare victory too early.
