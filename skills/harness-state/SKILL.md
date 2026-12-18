---
name: harness-state
description: >-
  Saves unfinished work to a file in the repo, so another session, person or
  computer can continue it. Use when part of a request will be left for later,
  in another session or for someone else, or when stopping before everything
  asked for is done. Use it before the final reply: private agent memory does
  not travel with the repo. Not needed when nothing is left pending.
---

# Harness State

Leave the pending work in the repo, where a fresh clone will find it. Chat history and private agent memory stay on one computer.

## Before stopping with work pending

Finish and test the current work as usual. Then write the notes once, at the end:

1. **Pick one file.** If the repo already tracks work (`progress.md`, `feature_list.json`, `TODO.md`), update that file in its own format. Otherwise create `progress.md`.
2. **Write three things:**
   - **Pending**: each remaining item in the user's own wording, with every number, format and rule. Copy it, do not summarize: the next session cannot see the chat.
   - **Done**: one line per finished item, plus the command that checks it.
   - **Open questions**: what the request does not settle. Leave this out if there are none.
3. **Make it findable.** Add one line pointing to the file in `AGENTS.md`, `CLAUDE.md` or `README.md`, whichever exists, unless it is already mentioned.

```markdown
# Progress

## Pending
- [ ] 3. refund(id, amount): gives back part of a payment. Throws above the amount paid.

## Done
- [x] 1. pay(id)
- [x] 2. receipt(id)

Check: `npm test` passes.

## Open questions
- Can a refunded payment be refunded again?
```

Do not add dates, session logs, evidence entries or a second tracking file unless the repo already uses them.

## When continuing

1. Read the notes and the code they touch.
2. Do the pending items together when they are small and related, then run the checks once. Go one at a time only when an item is large or risky.
3. Update the notes once, at the end. Mark an item done only if its check passed.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 05: why long tasks lose continuity.
