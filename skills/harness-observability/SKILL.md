---
name: harness-observability
description: >-
  Makes hidden failures visible, so a problem is found by reading instead of
  guessing. Use when fixing a bug whose cause the output did not name, such as a
  wrong or missing result with no error, even after the cause is found: the fix
  includes making that failure report itself. Also use when errors are swallowed
  or too vague to act on, or when a job, server or script gives no sign of what
  it did.
---

# Harness Observability

When the output does not explain the failure, improve the output first. Then fix the failure.

## Steps

1. **Find where the information is lost**: empty `catch` blocks, ignored return values and exit codes, default values that hide errors, background work nobody waits for, messages without the cause.
2. **Make it speak.** At those points report what was being done, on which item, and the original error: `row 14 skipped: invalid date "31/02/2026"`. Use the logger the project already has.
3. **Reproduce and read.** Run it again and let the output name the cause. Do this before changing the logic.
4. **Fix the cause**, then run it again to see the output change. Fixing the cause is not enough: input that is really bad (a corrupt file, an invalid row) must still produce the message from step 2 after your fix, not go quiet again. Check it with one bad input.
5. **Keep what helps the next time:**
   - a summary at the end: `imported 412, skipped 3`;
   - a non-zero exit code when the work failed;
   - for a server, a health address that checks what it depends on.

   Remove temporary probes.
6. **Say where to look.** If it is not obvious, add the command that shows the output to `AGENTS.md` or the README.

Ask the user before turning a silent skip into a hard stop, since something may depend on it. Keep passwords, tokens and personal data out of the output.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 11: why observability belongs in the harness.
