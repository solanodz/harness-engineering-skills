import { chmod, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  copyTemplate,
  TEMPLATE_DIR,
  detectPackageManager,
  detectProject,
  exists,
  initScriptFromCommands,
  verificationCommands,
  writeText
} from './harness-utils.mjs';
import { sectionTargets } from './skills-section.mjs';

export const NO_CHECK_COMMAND = 'No check command found. Add a test, or pass --commands "your command".';

const TRACKING_SECTION = `
## Pending work

\`progress.md\` lists what is left, what is done and open questions. Read it before starting. Update it before stopping with work left. \`feature_list.json\` lists features, each with an \`id\` and a \`status\`.
`;

export async function runCreateHarness(options = {}) {
  const target = path.resolve(options.target || process.cwd());
  const agentFile = options.agentFile || 'AGENTS.md';
  const force = Boolean(options.force);
  const tracking = Boolean(options.tracking);
  const project = await detectProject(target);
  project.packageManager = detectPackageManager(target, options.packageManager);
  const commands = options.commands
    ? String(options.commands).split(',').map((command) => command.trim()).filter(Boolean)
    : verificationCommands(project, options.packageManager);

  // Writing an init.sh that cannot fail would tell the agent every change passes.
  if (commands.length === 0) {
    const error = new Error(NO_CHECK_COMMAND);
    error.code = 'NO_CHECK_COMMAND';
    throw error;
  }

  await mkdir(target, { recursive: true });

  const replacements = {
    AGENT_FILE_NAME: agentFile,
    PRIMARY_VERIFICATION_COMMAND: './init.sh',
    VERIFICATION_COMMANDS: commands.map((command) => `- \`${command}\``).join('\n'),
    TRACKING_SECTION: tracking ? TRACKING_SECTION : '',
    SKILLS_SECTION: await readFile(path.join(TEMPLATE_DIR, 'skills-pointer.md'), 'utf8'),
    DATE: localDate()
  };

  const results = [];
  results.push(await copyTemplate('agents.md', path.join(target, agentFile), replacements, { force }));

  const initPath = path.join(target, 'init.sh');
  if (force || !await exists(initPath)) {
    await writeText(initPath, initScriptFromCommands(commands, { tracking }));
    await chmod(initPath, 0o755);
    results.push({ path: initPath, status: 'written' });
  } else {
    results.push({ path: initPath, status: 'skipped', reason: 'exists' });
  }

  if (tracking) {
    results.push(await copyTemplate('feature-list.json', path.join(target, 'feature_list.json'), {}, { force }));
    results.push(await copyTemplate('progress.md', path.join(target, 'progress.md'), replacements, { force }));
  }

  return { target, project, commands, results, claudeSkips: await claudeSkipsAgentsFile(target, agentFile) };
}

// With a CLAUDE.md that does not import it, Claude Code does not read AGENTS.md.
async function claudeSkipsAgentsFile(target, agentFile) {
  if (agentFile !== 'AGENTS.md') return false;
  const { targets: [claude] } = await sectionTargets({ ides: ['claude'], project: true, cwd: target });
  return path.basename(claude.file) === 'CLAUDE.md';
}

// The person's own calendar date, not UTC: in the evening in the Americas UTC is already tomorrow.
function localDate(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function printCreateHarnessResult({ target, project, commands, results, claudeSkips }) {
  console.log(`Created harness for ${target}`);
  console.log(`Detected stack: ${project.stack}`);
  console.log('Check command (./init.sh) runs:');
  for (const command of commands) {
    console.log(`  - ${command}`);
  }
  console.log('');
  for (const result of results) {
    console.log(`${result.status.toUpperCase()} ${path.relative(target, result.path)}${result.reason ? ` (${result.reason})` : ''}`);
  }
  if (claudeSkips) {
    console.log('');
    console.log('This project has a CLAUDE.md, so Claude Code does not read AGENTS.md. Add this line to CLAUDE.md: @AGENTS.md');
  }
  console.log('');
  console.log('Next: break something on purpose and run ./init.sh. It should fail.');
}
