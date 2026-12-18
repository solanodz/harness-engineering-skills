import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'scripts', 'cli.mjs');
const FIXTURES = path.join(ROOT, 'test', 'fixtures');
const NOT_CHECKED = 'Not checked: whether a test fails when the code is wrong.';

function cli(...args) {
  const run = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: run.status, out: run.stdout + run.stderr };
}

function validate(target, ...args) {
  return cli('validate', '--target', target, ...args);
}

function score(out) {
  const match = /Overall: (\d+)\/100/.exec(out);
  assert.ok(match, `no "Overall: N/100" line in:\n${out}`);
  return Number(match[1]);
}

async function tempDir(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'harness-validate-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function tempCopy(t, fixture) {
  const dir = await tempDir(t);
  await cp(path.join(FIXTURES, fixture), dir, { recursive: true });
  return dir;
}

test('files that create wrote in an empty folder do not pass', () => {
  const { code, out } = validate(path.join(FIXTURES, 'created-empty'));
  assert.ok(score(out) <= 49, out);
  assert.equal(code, 1);
  assert.match(out, /init\.sh only prints text/);
  assert.match(out, /progress\.md:\d+ still has template text/);
  assert.match(out, /feature_list\.json:\d+ still has template text/);
});

test('a path named in AGENTS.md that does not exist is reported', () => {
  const { out } = validate(path.join(FIXTURES, 'stale-path'));
  assert.ok(score(out) < 100, out);
  assert.match(out, /AGENTS\.md:\d+ names src\/inventory\/adjust\.js, which does not exist/);
  assert.ok(out.includes(NOT_CHECKED), out);
});

test('a minimal project with a real test scores 100 without tracking files', () => {
  const { code, out } = validate(path.join(FIXTURES, 'minimal'));
  assert.equal(score(out), 100, out);
  assert.equal(code, 0);
  assert.match(out, /Pending work: skipped/);
});

test('an empty folder has nothing to validate', async (t) => {
  const { code, out } = validate(await tempDir(t));
  assert.match(out, /Nothing to validate/);
  assert.equal(score(out), 0);
  assert.equal(code, 1);
});

test('this repo passes, with no false alarm about its own paths or commands', () => {
  const { code, out } = validate(ROOT, '--json');
  const result = JSON.parse(out);
  assert.equal(code, 0, out);
  assert.ok(result.overall >= 70, out);
  const named = result.groups.instructions.checks.filter((check) => /names exists/.test(check.title));
  assert.equal(named.length, 2);
  for (const check of named) {
    assert.equal(check.status, 'pass', JSON.stringify(check, null, 2));
  }
});

test('--run executes the check command and reports a failure', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  const good = validate(dir, '--run');
  assert.equal(score(good.out), 100, good.out);
  assert.match(good.out, /PASS The check command passes \(npm test\)/);

  await writeFile(path.join(dir, 'src', 'tip.js'), 'export function tip() {\n  return 0;\n}\n');
  const broken = validate(dir, '--run');
  assert.ok(score(broken.out) < 100, broken.out);
  assert.match(broken.out, /npm test exited with code 1/);

  const notRun = validate(dir);
  assert.equal(score(notRun.out), 100, 'without --run nothing is executed, so the broken code is not seen');
  assert.match(notRun.out, /Not checked: whether the check command passes/);
});

test('--json has overall, groups and notChecked', () => {
  const { out } = validate(path.join(FIXTURES, 'stale-path'), '--json');
  const result = JSON.parse(out);
  assert.equal(typeof result.overall, 'number');
  assert.deepEqual(Object.keys(result.groups), ['instructions', 'checkCommand', 'pendingWork']);
  assert.ok(Array.isArray(result.notChecked) && result.notChecked.length > 0);
});

test('report writes HTML with the evidence of every failed check', async (t) => {
  const dir = await tempDir(t);
  const output = path.join(dir, 'report.html');
  const { code } = cli('report', '--target', path.join(FIXTURES, 'stale-path'), '--output', output);
  assert.equal(code, 0);
  const html = await readFile(output, 'utf8');
  assert.match(html, /src\/inventory\/adjust\.js, which does not exist/);
  assert.ok(html.includes(NOT_CHECKED), html);
});

test('a command named in AGENTS.md that does not exist is reported', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  const file = path.join(dir, 'AGENTS.md');
  await writeFile(file, `${await readFile(file, 'utf8')}- Run \`npm run lint\` and \`./scripts/seed.sh\` before a commit.\n`);
  const { out } = validate(dir);
  assert.ok(score(out) < 100, out);
  assert.match(out, /AGENTS\.md:\d+ names `npm run lint`, but package\.json has no "lint" script/);
  assert.match(out, /AGENTS\.md:\d+ names `\.\/scripts\/seed\.sh`, which does not exist/);
});

test('things that only look like paths are not reported', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  const file = path.join(dir, 'AGENTS.md');
  const extra = [
    '- Never commit `.env`. CI uses `actions/setup-node@v4` and writes to `/tmp/out.json`.',
    '- Answers are `pass/fail`. Version `1.2.0`. Reads `config.port`. Globs like `src/**/*.js` are fine.',
    '- Docs: `example.com/guide/setup.md`. Placeholder: `skills/<name>/SKILL.md`. Build output goes to `dist/app.js`.'
  ].join('\n');
  await writeFile(file, `${await readFile(file, 'utf8')}${extra}\n`);
  const { out } = validate(dir);
  assert.equal(score(out), 100, out);
});

test('a check command that cannot stop on failure is reported', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  await writeFile(path.join(dir, 'init.sh'), '#!/bin/bash\nnpm test\necho "done"\n');
  const { out } = validate(dir);
  assert.ok(score(out) < 100, out);
  assert.match(out, /init\.sh has no "set -e"/);
});

test('npm\'s default test script does not count as a check', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  const file = path.join(dir, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  pkg.scripts.test = 'echo "Error: no test specified" && exit 1';
  await writeFile(file, JSON.stringify(pkg, null, 2));
  const { code, out } = validate(dir);
  assert.ok(score(out) <= 49, out);
  assert.equal(code, 1);
  assert.match(out, /package\.json "test" is npm's default placeholder/);
});

test('lines about other folders, branch names and per-package paths are not reported', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  await mkdir(path.join(dir, 'analiticas'), { recursive: true });
  await writeFile(path.join(dir, 'analiticas', 'notes.md'), 'x\n');
  await mkdir(path.join(dir, 'tests', 'repros'), { recursive: true });
  await writeFile(path.join(dir, 'tests', 'repros', 'a.txt'), 'x\n');
  await mkdir(path.join(dir, 'packages', 'core', 'tests', 'it'), { recursive: true });
  await writeFile(path.join(dir, 'packages', 'core', 'tests', 'it', 'main.rs'), 'fn main() {}\n');
  const file = path.join(dir, 'AGENTS.md');
  const extra = [
    '- The admin app lives in `~/projects/admin` and starts with `npm run dev`.',
    '- Open a PR from branch `analiticas/visitas-virtuales`.',
    '- Integration tests are one binary per package: `tests/it/main.rs`.'
  ].join('\n');
  await writeFile(file, `${await readFile(file, 'utf8')}${extra}\n`);
  const { out } = validate(dir);
  assert.equal(score(out), 100, out);
});

test('npm scripts are not reported when package.json lives in a subfolder', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  await mkdir(path.join(dir, 'web'));
  await rename(path.join(dir, 'package.json'), path.join(dir, 'web', 'package.json'));
  await writeFile(path.join(dir, 'init.sh'), '#!/bin/bash\nset -e\ncd web && npm test\n');
  const { out } = validate(dir);
  assert.doesNotMatch(out, /names `npm test`/);
});

test('a test:* script counts as the check command', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  const file = path.join(dir, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  pkg.scripts = { 'test:e2e': pkg.scripts.test };
  await writeFile(file, JSON.stringify(pkg, null, 2));
  await writeFile(path.join(dir, 'AGENTS.md'), '# Tip\n\nRun `npm run test:e2e` before saying a change is done.\n');
  const { out } = validate(dir);
  assert.match(out, /Check command \(npm run test:e2e\)/);
  assert.equal(score(out), 100, out);
});

test('without a test, the report names the lint and build scripts it found', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  const file = path.join(dir, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  pkg.scripts = { lint: 'eslint .', build: 'next build' };
  await writeFile(file, JSON.stringify(pkg, null, 2));
  await writeFile(path.join(dir, 'AGENTS.md'), '# Tip\n\nRun `npm run lint` before a commit.\n');
  const { out } = validate(dir);
  assert.ok(score(out) <= 49, out);
  assert.match(out, /package\.json has "lint", "build" but no "test" or "check" script/);
});

test('test files are found even behind a large hidden folder', async (t) => {
  const dir = await tempCopy(t, 'minimal');
  await mkdir(path.join(dir, '.store'));
  await Promise.all(Array.from({ length: 5100 }, (_, i) => writeFile(path.join(dir, '.store', `f${i}`), '')));
  const { out } = validate(dir);
  assert.match(out, /PASS At least one test file exists/);
});

test('a folder with many files does not use up the file budget', async (t) => {
  const { listRepoFiles } = await import('../scripts/lib/assess-harness.mjs');
  const dir = await tempDir(t);
  for (const folder of ['data/a', 'data/b', 'e2e']) await mkdir(path.join(dir, folder), { recursive: true });
  await Promise.all(Array.from({ length: 40 }, (_, i) => writeFile(path.join(dir, 'data', 'a', `f${i}`), '')));
  await Promise.all(Array.from({ length: 40 }, (_, i) => writeFile(path.join(dir, 'data', 'b', `f${i}`), '')));
  await writeFile(path.join(dir, 'e2e', 'login.spec.ts'), '');
  const files = await listRepoFiles(dir, { maxFiles: 50, perFolder: 10 });
  assert.ok(files.includes('e2e/login.spec.ts'), files.join('\n'));
  assert.ok(files.length <= 50);
});

test('a Python project with no tests has no check command, as create says', async (t) => {
  const dir = await tempDir(t);
  await writeFile(path.join(dir, 'pyproject.toml'), '[project]\nname = "x"\n');
  await writeFile(path.join(dir, 'AGENTS.md'), '# X\n\nA small script.\n');
  const { out } = validate(dir);
  assert.match(out, /Check command \(none found\)/);
  assert.ok(score(out) <= 49, out);
});
