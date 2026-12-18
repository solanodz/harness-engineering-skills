---
name: harness-scope
description: >-
  Keeps a large request from ending half done. Use when a request contains
  several separate features, is too big to finish and check in one go, or when
  earlier work left features partly built. Not needed for a single change or a
  short list of small related ones.
---

# Harness Scope

Four finished features are worth more than ten started ones.

## Steps

1. **List the features** in the user's own words. Give each a check anyone can do: "search `ana` and see Ana's two orders", not "search works".
2. **Order them.** First what others depend on, then what the user values most. If the order or the meaning of one changes the result, ask about that before starting.
3. **Finish one before starting the next.** A feature is finished when it works from end to end, its check passes and the earlier checks still do. Group only small ones that touch the same code.
4. **Keep to the request.** When you notice something else worth doing, write it down for the final reply and continue. Fix it now only if it blocks the feature.
5. **Stop between features, never inside one.** If time or context runs short, or one is blocked, leave the rest untouched and write down what is pending (`harness-state`).

If the repo already has a task list (`feature_list.json`, issues, `TODO.md`), use it and keep its format. Otherwise keep the list in the conversation and create no file for it.

## Report

For each feature: finished, blocked or not started, and the check that shows it. Then what you noticed and left alone.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lessons 07 and 08: why agents over-scope and under-finish.
