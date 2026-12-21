import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_MARKERS } from '../scripts/lib/assess-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts', 'cli.mjs');
const NODE_APP = path.join(ROOT, 'test', 'fixtures', 'node-app');
const NO_COMMAND = 'No check command found. Add a test, or pass --commands "your command".';

function cli(...args) {
  const run = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: run.status, out: run.stdout + run.stderr };
}

function initSh(dir) {
  return spawnSync('bash', ['init.sh'], { cwd: dir, encoding: 'utf8' });
}

function score(out) {
  const match = /Overall: (\d+)\/100/.exec(out);
  assert.ok(match, out);
  return Number(match[1]);
}

async function tempDir(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'harness-create-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function nodeApp(t) {
  const dir = await tempDir(t);
  await cp(NODE_APP, dir, { recursive: true });
  return dir;
}

const today = () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

test('an empty folder gets no files and a clear message', async (t) => {
  const dir = await tempDir(t);
  const { code, out } = cli('create', '--target', dir);
  assert.equal(code, 1);
  assert.ok(out.includes(NO_COMMAND), out);
  assert.deepEqual(await readdir(dir), []);
});

test("npm's default test script counts as no check command", async (t) => {
  const dir = await tempDir(t);
  await writeFile(path.join(dir, 'package.json'), JSON.stringify({
    name: 'x',
    scripts: { test: 'echo "Error: no test specified" && exit 1' }
  }));
  const { code, out } = cli('create', '--target', dir);
  assert.equal(code, 1);
  assert.ok(out.includes(NO_COMMAND), out);
  assert.deepEqual(await readdir(dir), ['package.json']);
});

test('--commands is used when nothing is detected', async (t) => {
  const dir = await tempDir(t);
  const { code } = cli('create', '--target', dir, '--commands', 'make check');
  assert.equal(code, 0);
  assert.deepEqual((await readdir(dir)).sort(), ['AGENTS.md', 'init.sh']);
  assert.match(await readFile(path.join(dir, 'init.sh'), 'utf8'), /^make check$/m);
});

test('a project with a test gets AGENTS.md and init.sh only, and init.sh passes', async (t) => {
  const dir = await nodeApp(t);
  const { code, out } = cli('create', '--target', dir);
  assert.equal(code, 0, out);
  assert.deepEqual((await readdir(dir)).sort(), ['AGENTS.md', 'init.sh', 'package.json', 'src', 'test']);
  const run = initSh(dir);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(out, /Next: break something on purpose and run \.\/init\.sh\. It should fail\.\s*$/);
});

test('init.sh fails when the code is broken', async (t) => {
  const dir = await nodeApp(t);
  cli('create', '--target', dir);
  await writeFile(path.join(dir, 'src', 'split.js'), 'export function split() {\n  return [];\n}\n');
  assert.notEqual(initSh(dir).status, 0);
});

test('AGENTS.md is short, has no template text and names no tracking file', async (t) => {
  const dir = await nodeApp(t);
  cli('create', '--target', dir);
  const agents = await readFile(path.join(dir, 'AGENTS.md'), 'utf8');
  assert.ok(agents.trimEnd().split('\n').length <= 30, agents);
  for (const marker of TEMPLATE_MARKERS) assert.ok(!agents.includes(marker), marker);
  assert.doesNotMatch(agents, /progress\.md|feature_list\.json|session-handoff/);
  assert.match(agents, /npm test/);
  assert.match(agents, /## Skills\n[\s\S]*load each skill whose description could apply/);
  const init = await readFile(path.join(dir, 'init.sh'), 'utf8');
  assert.doesNotMatch(init, /feature_list\.json/);
});

test('what create writes scores 100', async (t) => {
  const dir = await nodeApp(t);
  cli('create', '--target', dir);
  const { out } = cli('validate', '--target', dir, '--run');
  assert.equal(score(out), 100, out);
});

test('--tracking adds empty tracking files that score 100', async (t) => {
  const dir = await nodeApp(t);
  const { code } = cli('create', '--target', dir, '--tracking');
  assert.equal(code, 0);
  const files = (await readdir(dir)).sort();
  assert.deepEqual(files, ['AGENTS.md', 'feature_list.json', 'init.sh', 'package.json', 'progress.md', 'src', 'test']);
  assert.deepEqual(JSON.parse(await readFile(path.join(dir, 'feature_list.json'), 'utf8')), { features: [] });
  const progress = await readFile(path.join(dir, 'progress.md'), 'utf8');
  assert.ok(progress.includes(today()), progress);
  assert.match(progress, /Nothing pending/);
  const agents = await readFile(path.join(dir, 'AGENTS.md'), 'utf8');
  assert.match(agents, /progress\.md/);
  assert.match(agents, /feature_list\.json/);
  const { out } = cli('validate', '--target', dir);
  assert.equal(score(out), 100, out);
});

test('an existing AGENTS.md is kept unless --force', async (t) => {
  const dir = await nodeApp(t);
  await writeFile(path.join(dir, 'AGENTS.md'), '# Mine\n');
  const { out } = cli('create', '--target', dir);
  assert.match(out, /SKIPPED AGENTS\.md \(exists\)/);
  assert.equal(await readFile(path.join(dir, 'AGENTS.md'), 'utf8'), '# Mine\n');
  cli('create', '--target', dir, '--force');
  assert.notEqual(await readFile(path.join(dir, 'AGENTS.md'), 'utf8'), '# Mine\n');
});

test('--agent-file CLAUDE.md writes CLAUDE.md instead', async (t) => {
  const dir = await nodeApp(t);
  cli('create', '--target', dir, '--agent-file', 'CLAUDE.md');
  const files = await readdir(dir);
  assert.ok(files.includes('CLAUDE.md') && !files.includes('AGENTS.md'), files.join(' '));
});

test('a Python project with no tests gets no init.sh that always fails', async (t) => {
  const dir = await tempDir(t);
  await writeFile(path.join(dir, 'pyproject.toml'), '[project]\nname = "x"\n');
  await writeFile(path.join(dir, 'main.py'), 'print("hi")\n');
  const { code, out } = cli('create', '--target', dir);
  assert.equal(code, 1);
  assert.ok(out.includes(NO_COMMAND), out);
});

test('a Python project with tests gets pytest', async (t) => {
  const dir = await tempDir(t);
  await writeFile(path.join(dir, 'pyproject.toml'), '[project]\nname = "x"\n');
  await mkdir(path.join(dir, 'tests'));
  await writeFile(path.join(dir, 'tests', 'test_main.py'), 'def test_x():\n    assert True\n');
  const { code } = cli('create', '--target', dir);
  assert.equal(code, 0);
  assert.match(await readFile(path.join(dir, 'init.sh'), 'utf8'), /^python -m pytest$/m);
});
