#!/usr/bin/env node
// Part of the harness-environment skill. Copies only what a fresh clone has,
// installs dependencies the way the lockfile says, then starts or builds the
// project there. This folder's installed packages, ignored files and local
// config are left behind on purpose.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const USAGE = `Usage: node fresh-clone.mjs [--start "<command>"] [--url <url>]... [--expect <text>] [--install "<command>"] [--wait <seconds>] [--keep]

  --start    the documented start or build command (for example "npm start", "npm run build")
  --url      a URL to request once it answers; repeat for several
  --expect   text the response to each URL must contain
  --install  the install command, when the docs say something other than the lockfile default
  --wait     seconds to wait for the app (default 120)
  --keep     keep the temporary copy and print its path

Run it from the repo. Without --start it only installs. Exit code 0 when everything worked.`;

// --- shared core: start and request (same text in harness-e2e/scripts/run-real.mjs and harness-environment/scripts/fresh-clone.mjs) ---
function parseArgs(argv, flags) {
  const out = { url: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const name = a.replace(/^--/, '');
    if (!a.startsWith('--') || !(name in flags)) {
      console.error(`Unknown argument: ${a}\n\n${USAGE}`);
      process.exit(2);
    }
    if (flags[name] === 'bool') out[name] = true;
    else if (flags[name] === 'list') out[name].push(argv[++i]);
    else out[name] = argv[++i];
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function answers(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'manual' });
    return { status: res.status, body: await res.text() };
  } catch {
    return null;
  }
}

function tail(text, lines) {
  return text.trimEnd().split('\n').slice(-lines).join('\n');
}

// Starts `command` in `cwd`, waits for each URL to answer (or, without URLs,
// for the command to end or stay up for `waitSeconds`), requests the URLs and
// stops everything it started. Returns true when it all worked.
async function startAndRequest({ command, cwd, urls, expect, waitSeconds, env }) {
  for (const url of urls) {
    if (await answers(url)) {
      console.log(`FAIL: something already answers at ${url} before starting \`${command}\`.`);
      console.log('It may be a server started earlier, running code from before your last edit. Stop it and run this again.');
      return false;
    }
  }

  let output = '';
  const child = spawn(command, { cwd, shell: true, detached: true, env: { ...process.env, ...env } });
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  let exit = null;
  child.on('exit', (code, signal) => (exit = { code, signal }));
  const stop = () => {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {}
  };

  const deadline = Date.now() + waitSeconds * 1000;
  let ok = true;
  try {
    if (urls.length === 0) {
      while (exit === null && Date.now() < deadline) await sleep(250);
      if (exit === null) {
        console.log(`\`${command}\` is still running after ${waitSeconds} s with no crash.`);
      } else if (exit.code === 0) {
        console.log(`\`${command}\` finished with exit code 0.`);
      } else {
        console.log(`FAIL: \`${command}\` exited with code ${exit.code ?? exit.signal}.`);
        ok = false;
      }
    } else {
      for (const url of urls) {
        let res = null;
        while (!res && exit === null && Date.now() < deadline) {
          res = await answers(url);
          if (!res) await sleep(500);
        }
        if (!res) {
          console.log(exit !== null
            ? `FAIL: \`${command}\` exited with code ${exit.code ?? exit.signal} before ${url} answered.`
            : `FAIL: ${url} did not answer within ${waitSeconds} s.`);
          ok = false;
          break;
        }
        const found = expect === undefined || res.body.includes(expect);
        console.log(`GET ${url} -> ${res.status}${expect === undefined ? '' : found ? ` (contains "${expect}")` : ` (does NOT contain "${expect}")`}`);
        console.log(res.body.slice(0, 400).trimEnd());
        if (res.status >= 500 || !found) ok = false;
      }
    }
  } finally {
    stop();
  }
  console.log(`\n--- last lines of \`${command}\` ---\n${tail(output, ok ? 8 : 30) || '(no output)'}`);
  return ok;
}
// --- end of shared core ---

function installCommand(dir) {
  const has = (f) => existsSync(join(dir, f));
  if (has('package-lock.json') || has('npm-shrinkwrap.json')) return 'npm ci';
  if (has('pnpm-lock.yaml')) return 'pnpm install --frozen-lockfile';
  if (has('yarn.lock')) return 'yarn install --frozen-lockfile';
  if (has('bun.lockb') || has('bun.lock')) return 'bun install --frozen-lockfile';
  if (has('uv.lock')) return 'uv sync --frozen';
  if (has('poetry.lock')) return 'poetry install';
  if (has('requirements.txt')) return 'python3 -m venv .venv && .venv/bin/pip install -r requirements.txt';
  if (has('package.json')) return 'npm install';
  return null;
}

const opts = parseArgs(process.argv.slice(2), { start: 'value', url: 'list', expect: 'value', install: 'value', wait: 'value', keep: 'bool' });

let root;
try {
  root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
} catch {
  console.error('Run this inside the git repo.');
  process.exit(2);
}

// What a clone gets: tracked files plus new files git would not ignore (your
// uncommitted work, which will be committed with it).
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
const copy = mkdtempSync(join(tmpdir(), 'fresh-clone-'));
let copied = 0;
for (const f of files) {
  const from = join(root, f);
  if (!existsSync(from)) continue; // deleted but not yet committed
  mkdirSync(dirname(join(copy, f)), { recursive: true });
  try {
    copyFileSync(from, join(copy, f));
    copied++;
  } catch {}
}
console.log(`Copied ${copied} files (no ignored files, no installed packages) to ${copy}`);

let ok = true;
const install = opts.install ?? installCommand(copy);
if (install) {
  console.log(`Installing: ${install}`);
  const r = spawnSync(install, { cwd: copy, shell: true, encoding: 'utf8', env: { ...process.env, HUSKY: '0' } });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status !== 0) {
    console.log(`FAIL: \`${install}\` exited with code ${r.status}.\n${tail(out, 30)}`);
    ok = false;
  } else {
    console.log(`\`${install}\` worked.`);
  }
} else {
  console.log('No lockfile or manifest found, so nothing was installed. Pass --install if the docs say how.');
}

if (ok && opts.start) {
  ok = await startAndRequest({
    command: opts.start,
    cwd: copy,
    urls: opts.url,
    expect: opts.expect,
    waitSeconds: Number(opts.wait ?? 120),
  });
}

if (opts.keep) console.log(`Kept the copy at ${copy}`);
else rmSync(copy, { recursive: true, force: true });
console.log(ok ? '\nFRESH CLONE: PASS' : '\nFRESH CLONE: FAIL');
process.exit(ok ? 0 : 1);
