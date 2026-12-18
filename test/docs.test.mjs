import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts', 'cli.mjs');
const SKILLS = (await readdir(path.join(ROOT, 'skills'), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
const README = await readFile(path.join(ROOT, 'README.md'), 'utf8');

function cli(...args) {
  const run = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, CI: '1', NO_COLOR: '1' } });
  return run.stdout + run.stderr;
}

async function firstSentence(skill) {
  const text = await readFile(path.join(ROOT, 'skills', skill, 'SKILL.md'), 'utf8');
  const frontmatter = text.split('\n---')[0];
  const value = frontmatter.slice(frontmatter.indexOf('description:') + 12).split(/\n[a-z-]+:/)[0].replace(/^\s*[>|]-?/, '').replace(/\s+/g, ' ').trim();
  return value.match(/^.*?\.(?=\s|$)/)[0];
}

test('list shows the first sentence of each skill description', async () => {
  const out = cli('list').replace(/\s+/g, ' ');
  for (const skill of SKILLS) {
    assert.ok(out.includes(await firstSentence(skill)), `${skill}: "${await firstSentence(skill)}" not in list`);
  }
});

test('the catalog has an entry for every skill folder and no other', async () => {
  const { SKILL_CATALOG } = await import('../scripts/lib/skill-catalog.mjs');
  assert.deepEqual(Object.keys(SKILL_CATALOG).sort(), SKILLS);
  for (const entry of Object.values(SKILL_CATALOG)) assert.equal(entry.hint, undefined, 'hints come from SKILL.md');
});

test('README names every skill and no skill that does not exist', () => {
  for (const skill of SKILLS) assert.ok(README.includes(skill), `${skill} missing from README`);
  for (const name of new Set(README.match(/harness-[a-z0-9-]+/g))) {
    if (['harness-skills', 'harness-engineering', 'harness-engineering-skills'].includes(name)) continue;
    assert.ok(SKILLS.includes(name), `README names ${name}, which is not a skill`);
  }
});

test('every command and flag in the README exists in help', () => {
  const help = cli('help');
  const commands = new Set([...README.matchAll(/harness-skills(?:@\w+)? ([a-z]+)/g)].map((match) => match[1]));
  for (const command of commands) assert.match(help, new RegExp(`harness-skills ${command}\\b`), `command ${command}`);
  for (const flag of new Set(README.match(/(?<![\w-])--[a-z][a-z-]*/g))) {
    if (['--test', '--dry-run'].includes(flag)) continue; // node --test and npm pack --dry-run, for contributors
    assert.ok(help.includes(flag), `flag ${flag} is not in help`);
  }
});

test('no "Use harness-" phrasing in the README or after install', async (t) => {
  assert.doesNotMatch(README, /Use harness-/);
  const dir = await mkdtemp(path.join(os.tmpdir(), 'harness-docs-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.doesNotMatch(cli('install', '--yes', '--dest', dir), /Use harness-/);
});

test('every relative link in the README and docs/ points to a file', async () => {
  const files = ['README.md', ...(await readdir(path.join(ROOT, 'docs'), { recursive: true }))
    .filter((file) => file.endsWith('.md')).map((file) => path.join('docs', file))];
  for (const file of files) {
    const text = await readFile(path.join(ROOT, file), 'utf8');
    for (const [, target] of text.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/.test(target)) continue;
      assert.ok(existsSync(path.join(ROOT, path.dirname(file), target)), `${file} links to missing ${target}`);
    }
  }
});
