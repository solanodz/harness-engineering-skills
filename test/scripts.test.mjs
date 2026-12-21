import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUN_REAL = path.join(ROOT, 'skills/harness-e2e/scripts/run-real.mjs');
const FRESH = path.join(ROOT, 'skills/harness-environment/scripts/fresh-clone.mjs');

const core = (file) => {
  const s = readFileSync(file, 'utf8');
  return s.slice(s.indexOf('// --- shared core'), s.indexOf('// --- end of shared core'));
};

const freePort = () =>
  new Promise((resolve) => {
    const srv = createServer().listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

// A tiny app whose server needs a package that is installed in this folder
// but not declared in package.json: it runs here and not in a fresh clone.
function appWithUndeclaredPackage(port) {
  const dir = mkdtempSync(path.join(tmpdir(), 'hs-app-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir });
  git('init', '-q');
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', scripts: { start: 'node server.js' } }));
  writeFileSync(path.join(dir, 'package-lock.json'), JSON.stringify({ name: 'app', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'app', version: '1.0.0' } } }));
  writeFileSync(path.join(dir, 'server.js'), `const pad = require('padder');\nrequire('http').createServer((q, s) => s.end(pad('hi'))).listen(${port});\n`);
  writeFileSync(path.join(dir, '.gitignore'), 'node_modules\n');
  mkdirSync(path.join(dir, 'node_modules/padder'), { recursive: true });
  writeFileSync(path.join(dir, 'node_modules/padder/index.js'), "module.exports = (s) => '[' + s + ']';\n");
  git('add', '-A');
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init');
  return dir;
}

const run = (script, args, cwd) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', timeout: 120_000 });

test('the two skill scripts share the same start-and-request core', () => {
  const a = core(RUN_REAL);
  assert.ok(a.length > 500);
  assert.equal(core(FRESH), a);
});

test('run-real passes on the app here, and fresh-clone catches the undeclared package', async () => {
  const port = await freePort();
  const dir = appWithUndeclaredPackage(port);
  try {
    const url = `http://localhost:${port}/`;
    const here = run(RUN_REAL, ['--start', 'npm start', '--url', url, '--expect', '[hi]', '--wait', '20'], dir);
    assert.equal(here.status, 0, here.stdout + here.stderr);
    assert.match(here.stdout, /REAL APP: PASS/);

    const fresh = run(FRESH, ['--start', 'npm start', '--url', url, '--wait', '20'], dir);
    assert.equal(fresh.status, 1, fresh.stdout + fresh.stderr);
    assert.match(fresh.stdout, /Cannot find module 'padder'/);
    assert.match(fresh.stdout, /FRESH CLONE: FAIL/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
