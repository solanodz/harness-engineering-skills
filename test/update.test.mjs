import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts', 'cli.mjs');
const VERSION = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8')).version;
const SKILLS = (await readdir(path.join(ROOT, 'skills'), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const STAMP = '.harness-skills.json';
const OLD_TEXT = '---\nname: harness-state\ndescription: Old text.\n---\n\nOld body.\n';

function cli(...args) {
  const run = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, CI: '1' } });
  return { code: run.status, out: run.stdout + run.stderr };
}

async function installed(t, ...extra) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'harness-update-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { code, out } = cli('install', '--yes', '--dest', dir, ...extra);
  assert.equal(code, 0, out);
  return dir;
}

const skillFile = (dir, skill = 'harness-state') => path.join(dir, skill, 'SKILL.md');
const packaged = (skill = 'harness-state') => readFile(path.join(ROOT, 'skills', skill, 'SKILL.md'), 'utf8');

async function makeOld(dir) {
  await writeFile(skillFile(dir), OLD_TEXT);
  await writeFile(path.join(dir, 'harness-state', 'old-notes.md'), 'left from 1.9.0\n');
  await unlink(path.join(dir, 'harness-state', STAMP));
}

test('install stamps every skill with the package version', async (t) => {
  const dir = await installed(t);
  for (const skill of SKILLS) {
    const stamp = JSON.parse(await readFile(path.join(dir, skill, STAMP), 'utf8'));
    assert.equal(stamp.version, VERSION);
    assert.match(stamp.hash, /^[0-9a-f]{64}$/);
  }
});

test('install keeps an older skill but says how to update it', async (t) => {
  const dir = await installed(t);
  await makeOld(dir);
  const { code, out } = cli('install', '--yes', '--dest', dir);
  assert.equal(code, 0);
  assert.equal(await readFile(skillFile(dir), 'utf8'), OLD_TEXT);
  assert.match(out, /1 skill is older than this version\. Run: npx harness-skills@latest update/);
  assert.match(out, /12 of 13 skills up to date/);
});

test('update replaces an older skill with no stamp, and removes its stale files', async (t) => {
  const dir = await installed(t);
  await makeOld(dir);
  const { code, out } = cli('update', '--yes', '--dest', dir);
  assert.equal(code, 0, out);
  assert.equal(await readFile(skillFile(dir), 'utf8'), await packaged());
  assert.ok(existsSync(path.join(dir, 'harness-state', STAMP)));
  assert.ok(!existsSync(path.join(dir, 'harness-state', 'old-notes.md')));
  assert.match(out, new RegExp(`harness-state\\s+updated \\(version unknown\\) → ${VERSION.replaceAll('.', '\\.')}`));
  assert.match(out, /harness-audit\s+up to date/);
});

test('update names the old version when the stamp has one', async (t) => {
  const dir = await installed(t);
  const stampPath = path.join(dir, 'harness-state', STAMP);
  await writeFile(skillFile(dir), OLD_TEXT);
  const { hashSkillDir } = await import('../scripts/lib/install-skills.mjs');
  await writeFile(stampPath, JSON.stringify({ version: '1.9.0', hash: await hashSkillDir(path.join(dir, 'harness-state')) }));
  const { out } = cli('update', '--yes', '--dest', dir);
  assert.match(out, new RegExp(`harness-state\\s+updated 1\\.9\\.0 → ${VERSION.replaceAll('.', '\\.')}`));
  assert.equal(await readFile(skillFile(dir), 'utf8'), await packaged());
});

test('update keeps a skill edited after install, unless --force', async (t) => {
  const dir = await installed(t);
  const edited = `${await packaged()}\nMy own rule.\n`;
  await writeFile(skillFile(dir), edited);
  const kept = cli('update', '--yes', '--dest', dir);
  assert.equal(await readFile(skillFile(dir), 'utf8'), edited);
  assert.match(kept.out, /harness-state\s+kept \(edited locally\)/);
  cli('update', '--yes', '--force', '--dest', dir);
  assert.equal(await readFile(skillFile(dir), 'utf8'), await packaged());
});

test('update does not add skills that were not installed', async (t) => {
  const dir = await installed(t, '--skills', 'harness-state,harness-audit');
  const { out } = cli('update', '--yes', '--dest', dir);
  assert.deepEqual((await readdir(dir)).sort(), ['harness-audit', 'harness-state']);
  assert.match(out, /Not installed: [\w, -]*harness-scope/);
});

test('status reports each skill', async (t) => {
  const dir = await installed(t);
  const fresh = JSON.parse(cli('status', '--json', '--dest', dir).out);
  const skills = fresh.destinations[0].skills;
  assert.deepEqual(skills.map((item) => item.skill), SKILLS);
  assert.ok(skills.every((item) => item.state === 'up to date' && item.installedVersion === VERSION), JSON.stringify(skills));

  await writeFile(skillFile(dir), `${await packaged()}\nMine.\n`);
  const after = JSON.parse(cli('status', '--json', '--dest', dir).out);
  assert.equal(after.destinations[0].skills.find((item) => item.skill === 'harness-state').state, 'edited locally');

  const text = cli('status', '--dest', dir);
  assert.equal(text.code, 0);
  assert.match(text.out, /harness-state\s+edited locally/);
});

test('status says older and not installed', async (t) => {
  const dir = await installed(t, '--skills', 'harness-state');
  await makeOld(dir);
  const result = JSON.parse(cli('status', '--json', '--dest', dir).out).destinations[0].skills;
  assert.equal(result.find((item) => item.skill === 'harness-state').state, 'older');
  assert.equal(result.find((item) => item.skill === 'harness-state').installedVersion, null);
  assert.equal(result.find((item) => item.skill === 'harness-audit').state, 'not installed');
});

test('skills that are not from this package are never touched or listed', async (t) => {
  const dir = await installed(t);
  await mkdir(path.join(dir, 'my-own-skill'));
  await writeFile(path.join(dir, 'my-own-skill', 'SKILL.md'), 'mine\n');
  cli('install', '--yes', '--force', '--dest', dir);
  cli('update', '--yes', '--force', '--dest', dir);
  assert.doesNotMatch(cli('status', '--dest', dir).out, /my-own-skill/);
  cli('uninstall', '--yes', '--dest', dir);
  assert.deepEqual(await readdir(dir), ['my-own-skill']);
  assert.equal(await readFile(path.join(dir, 'my-own-skill', 'SKILL.md'), 'utf8'), 'mine\n');
});

test('install --force replaces everything and removes stale files', async (t) => {
  const dir = await installed(t);
  await makeOld(dir);
  cli('install', '--yes', '--force', '--dest', dir);
  assert.equal(await readFile(skillFile(dir), 'utf8'), await packaged());
  assert.ok(!existsSync(path.join(dir, 'harness-state', 'old-notes.md')));
});
