import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts', 'cli.mjs');
const SECTION = (await readFile(path.join(ROOT, 'templates', 'skills-pointer.md'), 'utf8')).trim();
// The text on master before 2.2.0.
const EARLIER = SECTION.replace(/ say and run the checks[^\n]*$/, ' say.');
const EDITED = SECTION.replace('At the start of every task', 'At the start of big tasks');

// A project and a home of its own: no test reads or writes the real home folder.
async function sandbox(t, files = {}) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'harness-section-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = path.join(root, 'project');
  const home = path.join(root, 'home');
  await mkdir(cwd);
  await mkdir(home);
  for (const [name, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), text);
  }
  const env = { ...process.env, CI: '1', HOME: home, USERPROFILE: home };
  delete env.CODEX_HOME;
  return {
    cwd,
    home,
    cli(...args) {
      const run = spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      return run.stdout;
    },
    read: (name) => readFile(path.join(root, name), 'utf8'),
    has: (name) => existsSync(path.join(root, name)),
    root
  };
}

const count = (text) => text.split('Working rules for agents live in the harness skills').length - 1;
const install = ['install', '--yes', '--project'];

test('install --yes writes no instruction file unless --section is given', async (t) => {
  const s = await sandbox(t);
  const out = s.cli(...install);
  assert.ok(!s.has('project/AGENTS.md') && !s.has('project/CLAUDE.md'));
  assert.match(out, /Add this to the project's AGENTS\.md or CLAUDE\.md/);
  assert.match(out, /run it again with --section/);
  s.cli(...install, '--section', '--no-section');
  assert.ok(!s.has('project/AGENTS.md'));
});

test('--section creates one AGENTS.md for the three tools, and running it again changes nothing', async (t) => {
  const s = await sandbox(t);
  assert.match(s.cli(...install, '--section'), /Skills section added to AGENTS\.md/);
  assert.equal(await s.read('project/AGENTS.md'), `${SECTION}\n`);
  assert.ok(!s.has('project/CLAUDE.md'));
  const out = s.cli(...install, '--section');
  assert.match(out, /Skills section in AGENTS\.md: up to date/);
  assert.doesNotMatch(out, /Add this to/);
  assert.equal(await s.read('project/AGENTS.md'), `${SECTION}\n`);
});

test('the text around the section stays as it was', async (t) => {
  for (const text of ['# Rules\n\nUse tabs.', '# Rules\n\nUse tabs.\n', '# Rules\n\nUse tabs.\n\n']) {
    const s = await sandbox(t, { 'project/AGENTS.md': text });
    s.cli(...install, '--section');
    assert.equal(await s.read('project/AGENTS.md'), `# Rules\n\nUse tabs.\n\n${SECTION}\n`);
    s.cli('uninstall', '--yes', '--project');
    assert.equal(await s.read('project/AGENTS.md'), '# Rules\n\nUse tabs.\n');
  }
});

test('a file with Windows line endings keeps them', async (t) => {
  const s = await sandbox(t, { 'project/AGENTS.md': '# Rules\r\n\r\nUse tabs.\r\n' });
  s.cli(...install, '--section');
  const text = await s.read('project/AGENTS.md');
  assert.equal(text.replaceAll('\r\n', '').includes('\n'), false);
  assert.match(s.cli('status', '--project'), /AGENTS\.md: up to date/);
  s.cli('uninstall', '--yes', '--project');
  assert.equal(await s.read('project/AGENTS.md'), '# Rules\r\n\r\nUse tabs.\r\n');
});

test('each tool gets the section in the file it reads', async (t) => {
  await t.test('separate CLAUDE.md and AGENTS.md: both', async (t) => {
    const s = await sandbox(t, { 'project/CLAUDE.md': '# C\n', 'project/AGENTS.md': '# A\n' });
    s.cli(...install, '--section');
    assert.equal(count(await s.read('project/CLAUDE.md')), 1);
    assert.equal(count(await s.read('project/AGENTS.md')), 1);
  });
  await t.test('CLAUDE.md that imports AGENTS.md: only AGENTS.md', async (t) => {
    const s = await sandbox(t, { 'project/CLAUDE.md': '@AGENTS.md\n', 'project/AGENTS.md': '# A\n' });
    s.cli(...install, '--section');
    assert.equal(await s.read('project/CLAUDE.md'), '@AGENTS.md\n');
    assert.equal(count(await s.read('project/AGENTS.md')), 1);
  });
  await t.test('.claude/CLAUDE.md that imports ../AGENTS.md: only AGENTS.md', async (t) => {
    const s = await sandbox(t, { 'project/.claude/CLAUDE.md': 'See @../AGENTS.md.\n', 'project/AGENTS.md': '# A\n' });
    s.cli(...install, '--section');
    assert.equal(count(await s.read('project/.claude/CLAUDE.md')), 0);
    assert.equal(count(await s.read('project/AGENTS.md')), 1);
  });
  await t.test('Claude Code alone in an empty project: CLAUDE.md', async (t) => {
    const s = await sandbox(t);
    s.cli(...install, '--ide', 'claude', '--section');
    assert.equal(count(await s.read('project/CLAUDE.md')), 1);
    assert.ok(!s.has('project/AGENTS.md'));
  });
  await t.test('Codex with AGENTS.override.md: the override', async (t) => {
    const s = await sandbox(t, { 'project/AGENTS.override.md': '# O\n', 'project/AGENTS.md': '# A\n' });
    s.cli(...install, '--ide', 'codex', '--section');
    assert.equal(count(await s.read('project/AGENTS.override.md')), 1);
    assert.equal(count(await s.read('project/AGENTS.md')), 0);
  });
});

test('a CLAUDE.md linked to AGENTS.md gets it once, and keeps it while one tool still has skills', async (t) => {
  const s = await sandbox(t, { 'project/AGENTS.md': '# A\n' });
  await symlink('AGENTS.md', path.join(s.cwd, 'CLAUDE.md'));
  s.cli(...install, '--section');
  assert.equal(count(await s.read('project/AGENTS.md')), 1);
  s.cli('uninstall', '--yes', '--project', '--ide', 'cursor,codex');
  assert.equal(count(await s.read('project/AGENTS.md')), 1);
  s.cli('uninstall', '--yes', '--project');
  assert.equal(await s.read('project/AGENTS.md'), '# A\n');
});

test('a global install writes the global files, and prints the section for Cursor', async (t) => {
  const s = await sandbox(t, { 'home/.claude/CLAUDE.md': '# Mine\n' });
  const out = s.cli('install', '--yes', '--section');
  assert.equal(await s.read('home/.claude/CLAUDE.md'), `# Mine\n\n${SECTION}\n`);
  assert.equal(await s.read('home/.codex/AGENTS.md'), `${SECTION}\n`);
  assert.ok(!s.has('project/AGENTS.md') && !s.has('project/CLAUDE.md'));
  assert.match(out, /added to ~\/\.claude\/CLAUDE\.md/);
  assert.match(out, /Add this to Cursor/);
  s.cli('uninstall', '--yes');
  assert.equal(await s.read('home/.claude/CLAUDE.md'), '# Mine\n');
  assert.ok(!s.has('home/.codex/AGENTS.md'));
});

test('update replaces an earlier text of the section, and only that', async (t) => {
  const s = await sandbox(t, { 'project/AGENTS.md': `# A\n\n${EARLIER}\n\n## After\n\nKeep me.\n` });
  s.cli(...install);
  assert.match(s.cli('status', '--project'), /AGENTS\.md: older/);
  assert.match(s.cli('update', '--project'), /AGENTS\.md: updated/);
  assert.equal(await s.read('project/AGENTS.md'), `# A\n\n${SECTION}\n\n## After\n\nKeep me.\n`);
  s.cli('uninstall', '--yes', '--project');
  assert.equal(await s.read('project/AGENTS.md'), '# A\n\n## After\n\nKeep me.\n');
});

test('an edited section is kept by update and uninstall, and replaced with --force', async (t) => {
  const s = await sandbox(t, { 'project/AGENTS.md': `${EDITED}\n` });
  s.cli(...install, '--section');
  assert.equal(await s.read('project/AGENTS.md'), `${EDITED}\n`);
  assert.match(s.cli('update', '--project'), /kept \(edited locally\)/);
  s.cli('uninstall', '--yes', '--project');
  assert.equal(await s.read('project/AGENTS.md'), `${EDITED}\n`);
  s.cli(...install);
  s.cli('update', '--project', '--force');
  assert.equal(await s.read('project/AGENTS.md'), `${SECTION}\n`);
});

test('update and status say when the section is missing, and write nothing', async (t) => {
  const s = await sandbox(t);
  s.cli(...install);
  assert.match(s.cli('update', '--project'), /No Skills section in AGENTS\.md\. To add it: npx harness-skills install --section --project/);
  const { sections } = JSON.parse(s.cli('status', '--project', '--json'));
  assert.deepEqual(sections.map(({ file, state }) => [path.basename(file), state]), [['AGENTS.md', 'not found']]);
  assert.ok(!s.has('project/AGENTS.md'));
});

test('a "Skills" heading of the user\'s own is not taken for this section', async (t) => {
  const own = '## Skills\n\nWe use the deploy skill.\n';
  const s = await sandbox(t, { 'project/AGENTS.md': own });
  s.cli(...install, '--section');
  assert.equal(await s.read('project/AGENTS.md'), `${own}\n${SECTION}\n`);
  s.cli('uninstall', '--yes', '--project');
  assert.equal(await s.read('project/AGENTS.md'), own);
});

test('a project keeps its section while skills are installed for all projects', async (t) => {
  const s = await sandbox(t);
  s.cli('install', '--yes');
  s.cli(...install, '--section');
  assert.match(s.cli('uninstall', '--yes', '--project'), /kept \(other installed skills use it\)/);
  assert.equal(await s.read('project/AGENTS.md'), `${SECTION}\n`);
});

test('create says when an existing CLAUDE.md hides the new AGENTS.md from Claude Code', async (t) => {
  const s = await sandbox(t, { 'project/CLAUDE.md': '# C\n' });
  await cp(path.join(ROOT, 'test', 'fixtures', 'node-app'), s.cwd, { recursive: true });
  const hint = /Claude Code does not read AGENTS\.md\. Add this line to CLAUDE\.md: @AGENTS\.md/;
  assert.match(s.cli('create', '--target', '.'), hint);
  await writeFile(path.join(s.cwd, 'CLAUDE.md'), '@AGENTS.md\n');
  assert.doesNotMatch(s.cli('create', '--target', '.'), hint);
});
