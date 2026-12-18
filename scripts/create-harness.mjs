#!/usr/bin/env node
import { printCreateHarnessResult, runCreateHarness } from './lib/run-create-harness.mjs';
import { parseArgs } from './lib/harness-utils.mjs';

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  console.log(`Usage: node scripts/create-harness.mjs [--target DIR] [--agent-file AGENTS.md|CLAUDE.md] [--package-manager npm|pnpm|yarn|bun] [--commands "a,b"] [--tracking] [--force]

Writes AGENTS.md (or CLAUDE.md) and an init.sh that runs the project's checks.
--tracking also writes an empty feature_list.json and progress.md.
Writes nothing when no check command is found. Existing files are skipped unless --force is set.`);
  process.exit(0);
}

const result = await runCreateHarness({
  target: args.target || args._[0],
  agentFile: args.agentFile,
  packageManager: args.packageManager,
  commands: args.commands,
  force: Boolean(args.force),
  tracking: Boolean(args.tracking)
});

printCreateHarnessResult(result);
