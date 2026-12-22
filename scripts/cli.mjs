#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installSkills, listAvailableSkills, parseIdeList, skillsStatus, updateSkills } from './lib/install-skills.mjs';
import { printCreateHarnessResult, runCreateHarness } from './lib/run-create-harness.mjs';
import { printValidateHarnessResult, runValidateHarness } from './lib/run-validate-harness.mjs';
import { parseArgs } from './lib/harness-utils.mjs';
import { c, isInteractive, printBanner, promptConfirm } from './lib/cli-ui.mjs';
import { getSkillMeta } from './lib/skill-catalog.mjs';
import { countOlder, displayPath, installSections, printInstallSuccess, resolveInstallOptions } from './lib/prompt-install.mjs';
import { printUninstallSuccess, resolveUninstallOptions } from './lib/prompt-uninstall.mjs';
import { idesWithSkills, removeUnusedSections, sectionTargets, updateSection } from './lib/skills-section.mjs';
import { uninstallSkills } from './lib/uninstall-skills.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGE_VERSION = JSON.parse(readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8')).version;
const PACKAGE_NAME = JSON.parse(readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8')).name;

const HELP = `${PACKAGE_NAME} — Skills that help coding agents finish work reliably

Quick start:
  npx harness-skills install              Install skills (Cursor, Claude Code, Codex)
  npx harness-skills create --target .    Add AGENTS.md and init.sh to a project
  npx harness-skills validate --target .  Check your project setup

Usage:
  harness-skills <command> [options]

Commands:
  install    Copy skills into your IDE (Cursor, Claude Code, Codex)
  update     Replace installed skills that are older than this version
  status     Show the installed version and state of each skill
  uninstall  Remove harness-skills from your IDE folders
  create     Add AGENTS.md and an init.sh that runs the project's checks
  validate   Check that a project's instructions and check command hold up
  report     Write an HTML assessment report
  list       Show available skills
  help       Show this help

Install:
  harness-skills install [--global|--project] [--ide cursor,claude,codex|all]
                         [--dest DIR] [--skills name,name] [--force]
                         [--section|--no-section] [--yes] [--no-interactive]

  --global           Install to each tool's global skills folder (default scope)
  --project          Install to this repo (.cursor, .claude, .agents/skills)
  --ide              Target IDE(s): cursor, claude, codex, or all (default: all)
  --dest DIR         Custom destination (single folder; skips --ide paths)
  --skills           Comma-separated skill names (skips interactive picker)
  --force            Overwrite existing skill directories (without it, installed
                     skills are kept: use update to bring them to this version)
  --section          Add the Skills section, which tells agents to check the skills
                     on every task, to the instruction file each tool reads
                     (with --project, this repo's CLAUDE.md or AGENTS.md)
  --no-section       Do not ask about it
  --yes, -y          Install all skills without prompts. Adds no section
                     unless --section is given
  --no-interactive   Same as --yes (for CI)

Update:
  harness-skills update [--global|--project] [--ide cursor,claude,codex|all]
                        [--dest DIR] [--skills name,name] [--force]

  Replaces only skills that are installed and older. A skill edited after it
  was installed is kept unless --force. Skills not installed are not added.
  The Skills section is updated the same way where it is already present.

Status:
  harness-skills status [--global|--project] [--ide ...] [--dest DIR] [--json]

  Each skill: up to date, older, edited locally, or not installed.
  Also says whether each tool's instruction file has the Skills section.

Uninstall:
  harness-skills uninstall [--global|--project] [--ide cursor,claude,codex|all]
                           [--dest DIR] [--skills name,name] [--yes]

  Removes only skills from this package catalog (harness-*). Other skills in the
  same folder are left untouched. The Skills section is removed too, once no
  installed skill needs it.

IDE install paths (default --ide all):
  Cursor       ~/.cursor/skills/ or .cursor/skills/
  Claude Code  ~/.claude/skills/ or .claude/skills/
  Codex        ~/.codex/skills/ or .agents/skills/

Create:
  harness-skills create [--target DIR] [--agent-file AGENTS.md|CLAUDE.md]
                        [--package-manager npm|pnpm|yarn|bun]
                        [--commands "cmd one,cmd two"] [--tracking] [--force]

  Writes AGENTS.md (or CLAUDE.md) and init.sh with the project's test, lint and
  build commands. Writes nothing when no check command is found.
  --commands         Use these commands instead of the detected ones
  --tracking         Also write an empty feature_list.json and progress.md
  --force            Overwrite existing files

Validate:
  harness-skills validate [--target DIR] [--run] [--json] [--html FILE]
                          [--min-score 70]

  Checks that the commands and paths in AGENTS.md exist, that the check command
  runs something and stops on failure, and that no template text is left.
  Score = checks passed out of checks that apply. It runs nothing unless:
  --run              Also run the check command and report its exit code

Report:
  harness-skills report [--target DIR] [--output FILE]

Examples:
  npx harness-skills install
  npx harness-skills install --project
  npx harness-skills@latest update
  npx harness-skills status
  npx harness-skills list
  npx harness-skills uninstall --yes
  npx harness-skills create --target .
  npx harness-skills validate --target . --run
  npx harness-skills help
  npx github:solanodz/harness-engineering-skills install

Legacy npm name (still works):
  npx harness-engineering-skills install
`;

async function runList() {
  printBanner(PACKAGE_VERSION);
  const skills = await listAvailableSkills();
  console.log(c.bold('  Available skills'));
  console.log(c.dim('  Install once. A skill loads when a request matches its description.\n'));
  for (const skill of skills) {
    const meta = getSkillMeta(skill);
    console.log(`  ${c.cyan('◆')} ${c.bold(meta.label)} ${c.dim(`(${skill})`)}`);
    console.log(`    ${c.yellow(meta.subsystem)} ${c.dim('·')} ${meta.hint}`);
    console.log('');
  }
}

async function runInstall(args) {
  if (args.global && args.project) {
    throw new Error('Use either --global or --project, not both.');
  }

  const installOptions = await resolveInstallOptions(args, { version: PACKAGE_VERSION });
  const result = await installSkills({
    dest: installOptions.dest,
    project: installOptions.project,
    ides: installOptions.ides,
    skills: installOptions.skills,
    force: installOptions.force,
    cwd: process.cwd()
  });
  printInstallSuccess(result, await installSections(installOptions));

  const older = countOlder(result.installs);
  if (older > 0 && installOptions.interactive && isInteractive()
    && await promptConfirm({ message: `Update ${older} ${older === 1 ? 'skill' : 'skills'}?`, initial: true })) {
    printUpdate(await updateSkills({
      dest: installOptions.dest,
      project: installOptions.project,
      ides: installOptions.ides,
      skills: installOptions.skills,
      cwd: process.cwd()
    }));
  }
}

function scopeOptions(args) {
  if (args.global && args.project) {
    throw new Error('Use either --global or --project, not both.');
  }
  return {
    dest: args.dest,
    project: Boolean(args.project),
    ide: args.ide ?? 'all',
    skills: args.skills,
    cwd: process.cwd()
  };
}

function printUpdate({ version, updates }) {
  for (const update of updates) {
    console.log(`  ${c.bold(update.label)} ${c.dim(`(${update.path})`)}`);
    for (const result of update.results.filter((item) => item.status !== 'not installed')) {
      const mark = result.updated ? c.green('✓') : result.status === 'up to date' ? c.dim('·') : c.yellow('○');
      console.log(`    ${mark} ${result.skill.padEnd(24)} ${result.status}`);
    }
    const missing = update.results.filter((item) => item.status === 'not installed').map((item) => item.skill);
    if (missing.length) console.log(c.dim(`    Not installed: ${missing.join(', ')}. Add them with install.`));
    console.log('');
  }
  const updated = updates.reduce((sum, update) => sum + update.results.filter((result) => result.updated).length, 0);
  const kept = updates.reduce((sum, update) => sum + update.results.filter((result) => result.status.startsWith('kept')).length, 0);
  const keptText = kept ? ` ${kept} kept, edited locally: --force replaces ${kept === 1 ? 'it' : 'them'}.` : '';
  console.log(`  ${updated} updated to ${version}.${keptText}`);
}

// Only the files of tools that have skills installed.
async function installedSections({ ide, project, cwd, dest }) {
  const ides = dest ? [] : await idesWithSkills({ ides: parseIdeList(ide), project, cwd });
  return sectionTargets({ ides, project, cwd, dest });
}

async function runUpdate(args) {
  const options = scopeOptions(args);
  const force = Boolean(args.force);
  printUpdate(await updateSkills({ ...options, force }));

  const { targets } = await installedSections(options);
  for (const { file, state } of targets) {
    if (state === 'not found') {
      console.log(`  No Skills section in ${displayPath(file)}. To add it: npx harness-skills install --section${options.project ? ' --project' : ''}`);
    } else {
      console.log(`  Skills section in ${displayPath(file)}: ${await updateSection(file, { force })}`);
    }
  }
}

async function runStatus(args) {
  const options = scopeOptions(args);
  const status = await skillsStatus(options);
  const { targets } = await installedSections(options);
  status.sections = targets.map(({ file, ides, state }) => ({ file, ides, state }));
  if (args.json) {
    console.log(JSON.stringify(status, null, 2));
    return;
  }
  console.log(`  harness-skills ${status.version}`);
  console.log('');
  for (const destination of status.destinations) {
    console.log(`  ${c.bold(destination.label)} ${c.dim(`(${destination.path})`)}`);
    for (const item of destination.skills) {
      const version = item.installedVersion ? c.dim(` (${item.installedVersion})`) : '';
      console.log(`    ${item.skill.padEnd(24)} ${item.state}${version}`);
    }
    console.log('');
  }
  for (const section of status.sections) {
    console.log(`  Skills section in ${displayPath(section.file)}: ${section.state}`);
  }
  if (!options.project && status.sections.some((section) => section.state === 'not found')) {
    console.log(c.dim('  A project can also have it in its own AGENTS.md or CLAUDE.md: status --project.'));
  }
}

async function runUninstall(args) {
  if (args.global && args.project) {
    throw new Error('Use either --global or --project, not both.');
  }

  const uninstallOptions = await resolveUninstallOptions(args, { version: PACKAGE_VERSION });
  const result = await uninstallSkills({
    dest: uninstallOptions.dest,
    project: uninstallOptions.project,
    ides: uninstallOptions.ides,
    skills: uninstallOptions.skills,
    cwd: process.cwd()
  });
  printUninstallSuccess(result, await removeUnusedSections({
    ides: result.ides,
    project: uninstallOptions.project,
    dest: uninstallOptions.dest
  }));
}

async function runCreate(args) {
  const result = await runCreateHarness({
    target: args.target || args._[0],
    agentFile: args.agentFile,
    packageManager: args.packageManager,
    commands: args.commands,
    force: Boolean(args.force),
    tracking: Boolean(args.tracking)
  });
  printCreateHarnessResult(result);
}

async function runValidate(args) {
  const result = await runValidateHarness({
    target: args.target || args._[0],
    minScore: args.minScore,
    html: args.html,
    run: Boolean(args.run)
  });
  printValidateHarnessResult(result, { json: Boolean(args.json) });
}

async function runReport(args) {
  const target = path.resolve(args.target || args._[0] || process.cwd());
  const output = path.resolve(args.output || path.join(target, 'harness-assessment.html'));
  const result = await runValidateHarness({ target, html: output });
  console.log(`HTML report written to ${output}`);
  console.log(`Overall: ${result.result.overall}/100`);
}

async function main() {
  const argv = process.argv.slice(2);
  // A leading flag (harness-skills --help) is an option, not a command.
  const [commandRaw, ...rest] = argv[0]?.startsWith('-') ? [undefined, ...argv] : argv;
  const command = commandRaw?.toLowerCase();
  const args = parseArgs(rest);

  if (args.help || args.version) {
    if (args.version) {
      console.log(PACKAGE_VERSION);
      return;
    }
    console.log(HELP);
    return;
  }

  if (!command || command === 'help') {
    console.log(HELP);
    return;
  }

  switch (command) {
    case 'install':
      await runInstall(args);
      break;
    case 'uninstall':
      await runUninstall(args);
      break;
    case 'update':
      await runUpdate(args);
      break;
    case 'status':
      await runStatus(args);
      break;
    case 'create':
      await runCreate(args);
      break;
    case 'validate':
      await runValidate(args);
      break;
    case 'report':
      await runReport(args);
      break;
    case 'list':
      await runList();
      break;
    default:
      console.error(`Unknown command: ${commandRaw}\n`);
      console.log(HELP);
      process.exitCode = 1;
  }
}

main().catch((error) => {
  if (error?.code === 'EEXIST') {
    console.error('Install failed: destination already exists. Re-run with --force to overwrite.');
  } else {
    console.error(error.message || error);
  }
  process.exitCode = 1;
});
