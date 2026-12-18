---
name: harness-diagnose
description: >-
  Finds why an agent keeps failing in a repo and changes the repo so it stops.
  Use when the same task or error has failed twice, or the user says agents
  keep making the same mistake.
---

# Harness Diagnose

A repeated mistake usually means the repo allows it or hides something. Fix that before rewording the prompt or changing the model.

## Steps

1. **Get the evidence**: what was asked, what the agent did, and the exact error or wrong result. Check the git history, logs and the files involved. If the failure can be reproduced, reproduce it.
2. **Name one cause**, the first that explains the evidence:

   | Cause | Sign | Typical fix |
   |---|---|---|
   | Request | It built something else | Write down the expected result as an example |
   | Knowledge | It broke a rule or used a place it could not know about | Make the wrong way fail, or write the rule where it will be read |
   | Environment | Installing, starting or testing fails | Repair the setup (`harness-environment`) |
   | Checks | It said done and it was not | A check that fails on this mistake (`harness-verification`) |
   | Memory | A new session started from zero | Notes in the repo (`harness-state`) |

3. **Make the smallest lasting fix.** Prefer them in this order:
   1. Make the mistake impossible: remove the duplicate, generate the file, restrict the path.
   2. Make it fail loudly: a test, lint rule or script in the normal check command, with a message that says what to do instead.
   3. Write one line in `AGENTS.md`, when neither of the above is practical.
4. **Prove it.** Make the same mistake on purpose and confirm it is now blocked or reported. Then undo it.

After two fixes that do not hold, stop and show the user the evidence instead of trying a third.

## Report

The cause, the evidence for it, what changed, and what happened when the mistake was repeated. If the cause is a guess, say so.

## Course reference

Based on [Learn Harness Engineering](https://github.com/walkinglabs/learn-harness-engineering) (MIT), Lesson 01: why capable agents still fail.
