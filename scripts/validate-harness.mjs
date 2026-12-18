#!/usr/bin/env node
import { printValidateHarnessResult, runValidateHarness } from './lib/run-validate-harness.mjs';
import { parseArgs } from './lib/harness-utils.mjs';

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  console.log(`Usage: node scripts/validate-harness.mjs [--target DIR] [--run] [--json] [--html FILE]

Checks three things in a project:
  instructions   commands and paths named in AGENTS.md exist, no template text
  check command  found, runs something real, stops on failure, tests exist
  pending work   only when progress.md or feature_list.json exist

--run also executes the check command. Exit code is 0 when the score is at
least --min-score (default 70).`);
  process.exit(0);
}

const result = await runValidateHarness({
  target: args.target || args._[0],
  minScore: args.minScore,
  html: args.html,
  run: Boolean(args.run)
});

printValidateHarnessResult(result, { json: Boolean(args.json) });
