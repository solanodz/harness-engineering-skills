---
name: harness-evaluator
description: >-
  Gets your own finished work reviewed by a fresh agent before you call it
  done. Use after writing a large change, or one that touches money,
  permissions or stored data, and when the user asks for an independent review.
---

# Harness Evaluator

Whoever wrote the code reads what they meant. A reviewer without that context reads what is there.

If this session did not write the change, you are already that reviewer: skip step 2 and follow the reviewer instructions yourself.

## Steps

1. **Collect the inputs**: the request in the user's own words, the diff, and the command that runs the checks. If the request is not written anywhere, ask for it.
2. **Start a fresh reviewer**: a subagent, or a new session if there are no subagents. Give it those inputs and the instructions below. Leave out your own opinion and explanation of the change, because they bias the review. If neither is possible, review it yourself and say it was not independent.
3. **Check each finding** by running it. Drop the ones you cannot demonstrate.
4. **Report** with the format below. If you are the author, fix the confirmed problems and have only those fixes reviewed again, once. If the user only asked for a review, change nothing.

## Reviewer instructions

> Review this change against the request. Do not edit files.
> 1. List every requirement in the request. For each one, run something that shows whether it is met.
> 2. Try inputs the author may have skipped: empty, zero, negative, repeated, very large, not allowed.
> 3. Look for what the change broke or added that nobody asked for.
> 4. For each problem give: the input, what happened, what should happen, file and line.

## Report

Start with the verdict: **ready**, **needs changes** or **cannot tell**. Then:

| Requirement | Met? | How it was checked |
|---|---|---|

Then the problems, most serious first, each with the input that shows it. Say what nobody checked.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 09 and Project 05: separating the implementer from the reviewer.
