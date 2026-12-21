#!/usr/bin/env node
// Part of the harness-e2e skill. Starts the real app the way a user would,
// requests it, prints what it answered and stops it again.
import { spawn } from 'node:child_process';

const USAGE = `Usage: node run-real.mjs --start "<command>" [--url <url>]... [--expect <text>] [--wait <seconds>]

  --start   the command a user runs (for example "npm start", "npx eleventy --serve")
  --url     a URL to request once it answers; repeat for several. Without --url the
            command must finish with exit code 0, or still be running after --wait
  --expect  text the response to each URL must contain
  --wait    seconds to wait for the app (default 60)

Run it from the repo. Exit code 0 when everything worked, 1 when not.`;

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

const opts = parseArgs(process.argv.slice(2), { start: 'value', url: 'list', expect: 'value', wait: 'value' });
if (!opts.start) {
  console.error(USAGE);
  process.exit(2);
}
const ok = await startAndRequest({
  command: opts.start,
  cwd: process.cwd(),
  urls: opts.url,
  expect: opts.expect,
  waitSeconds: Number(opts.wait ?? 60),
});
console.log(ok ? '\nREAL APP: PASS' : '\nREAL APP: FAIL');
process.exit(ok ? 0 : 1);
