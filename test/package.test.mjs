import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SELF = 'test/package.test.mjs';

// Removed by feat-012. None may come back, and nothing may point to them.
const REMOVED = [
  'scripts/run-benchmark.mjs',
  'scripts/render-assessment-html.mjs',
  'references/course',
  'copyFileSafe',
  'templates/clean-state-checklist.md',
  'templates/env.example',
  'templates/environment-checklist.md',
  'templates/evaluator-rubric.md',
  'templates/failure-diagnosis.md',
  'templates/feature-list.schema.json',
  'templates/init.sh',
  'templates/repo-map.md',
  'templates/session-handoff.md',
  'templates/sprint-contract.md'
];

async function repoFiles(dir = ROOT, relative = '') {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules'].includes(entry.name)) continue;
    const rel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await repoFiles(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

test('every template is read by a script', async () => {
  const lib = path.join(ROOT, 'scripts', 'lib');
  const code = (await Promise.all((await readdir(lib)).map((name) => readFile(path.join(lib, name), 'utf8')))).join('\n');
  for (const name of await readdir(path.join(ROOT, 'templates'))) {
    assert.ok(code.includes(`'${name}'`), `templates/${name} is not read by any file in scripts/lib`);
  }
});

test('every script answers --help', () => {
  for (const name of execFileSync('ls', [path.join(ROOT, 'scripts')], { encoding: 'utf8' }).split('\n')) {
    if (!name.endsWith('.mjs')) continue;
    const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', name), '--help'], { encoding: 'utf8' });
    assert.equal(run.status, 0, `${name} --help exited ${run.status}\n${run.stdout}${run.stderr}`);
  }
});

test('the npm package has no removed files and stays small', () => {
  const output = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  // npm 10 and 11 print a list; npm 12 prints an object keyed by package name.
  const [pack] = Array.isArray(output) ? output : Object.values(output);
  const paths = pack.files.map((file) => file.path);
  assert.ok(!paths.some((file) => file.startsWith('references/')), paths.join('\n'));
  for (const removed of REMOVED) assert.ok(!paths.some((file) => file.startsWith(removed)), removed);
  assert.ok(paths.length < 40, `${paths.length} files`);
});

test('removed files are gone and named nowhere outside docs/specs', async () => {
  const files = await repoFiles();
  for (const removed of REMOVED) {
    assert.ok(!files.some((file) => file.startsWith(removed)), `${removed} still exists`);
  }
  for (const file of files) {
    if (file.startsWith('docs/specs/') || file === SELF || file.startsWith('test/fixtures/')) continue;
    const text = await readFile(path.join(ROOT, file), 'utf8').catch(() => '');
    for (const removed of REMOVED) {
      assert.ok(!text.includes(removed), `${file} still names ${removed}`);
    }
  }
});
