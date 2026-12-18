// Checks what a person can confirm by opening one file: that the commands and paths the
// instructions name exist, that the check command runs something and stops on failure,
// and that no template text is left. When a token might not be a path, it is skipped:
// one false alarm teaches people to ignore the whole report.
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { GENERATED_DIRS, detectPackageManager, isTestFile, listRepoFiles } from './harness-utils.mjs';

export const TEMPLATE_MARKERS = [
  '[Completed item',
  '[Current work item]',
  '[Next action item]',
  'YYYY-MM-DD',
  'feat-XXX',
  'Replace this placeholder',
  'replace this line with',
  'path/to/file'
];

const TRACKING_FILES = ['progress.md', 'feature_list.json', 'feature-list.json', 'session-handoff.md'];
const ELSEWHERE_LINE = /(^|[\s`(])(~\/|\/Users\/|\/home\/)/;
const BRANCH_BEFORE = /\b(branch|rama|checkout|origin|remote|tag|merge)\b[^`]*$/i;
const HEDGED_LINE = /\b(if present|if it exists|if they exist|if any|optional|e\.g\.|for example|example:|such as)\b/i;
const NOT_A_PATH = /[\s@:*<>{}$`|=?,()[\]'"]|\.\.\./;
const SHELL_FENCES = new Set(['', 'bash', 'sh', 'shell', 'zsh', 'console']);
const NPM_PLACEHOLDER = /no test specified/;
const RUN_TIMEOUT_MS = 10 * 60 * 1000;

const NOT_CHECKED_RUN = 'whether the check command passes. Run validate with --run to execute it.';
const NOT_CHECKED_TESTS = 'whether a test fails when the code is wrong. Ask your agent to audit the repo (harness-audit).';

export { listRepoFiles };

export async function assessHarness(root, { run = false } = {}) {
  const repo = await readRepo(root);
  const instructions = instructionsGroup(repo);
  const checkCommand = checkCommandGroup(repo, { run });
  const pendingWork = pendingWorkGroup(repo);
  const groups = { instructions, checkCommand, pendingWork };

  const notChecked = [];
  if (!run && checkCommand.command) notChecked.push(NOT_CHECKED_RUN);
  notChecked.push(NOT_CHECKED_TESTS);

  if (repo.instructionFiles.length === 0 && !checkCommand.command) {
    return {
      overall: 0,
      passed: 0,
      applicable: 0,
      capped: false,
      nothingToValidate: true,
      groups,
      notChecked
    };
  }

  const checks = Object.values(groups).flatMap((group) => group.checks);
  const applicable = checks.filter((check) => check.status !== 'skip').length;
  const passed = checks.filter((check) => check.status === 'pass').length;
  let overall = applicable === 0 ? 0 : Math.round((passed / applicable) * 100);
  const [found, real] = checkCommand.checks;
  const capped = (found.status === 'fail' || real.status === 'fail') && overall > 49;
  if (capped) overall = 49;

  return { overall, passed, applicable, capped, nothingToValidate: false, groups, notChecked };
}

async function readRepo(root) {
  const read = async (name) => {
    const full = path.join(root, name);
    return existsSync(full) && statSync(full).isFile() ? readFile(full, 'utf8') : null;
  };

  const instructionFiles = [];
  for (const name of ['AGENTS.md', 'CLAUDE.md']) {
    const text = await read(name);
    if (text !== null) instructionFiles.push({ name, text });
  }

  const tracking = [];
  for (const name of TRACKING_FILES) {
    const text = await read(name);
    if (text !== null) tracking.push({ name, text });
  }

  let packageJson = null;
  let packageJsonError = null;
  const packageText = await read('package.json');
  if (packageText !== null) {
    try {
      packageJson = JSON.parse(packageText);
    } catch (error) {
      packageJsonError = error.message;
    }
  }

  const gitignore = ((await read('.gitignore')) || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !/[*?[!]/.test(line))
    .map((line) => line.replace(/^\/+|\/+$/g, ''));

  return {
    root,
    instructionFiles,
    tracking,
    packageJson,
    packageJsonError,
    initSh: await read('init.sh'),
    makefile: await read('Makefile'),
    readme: await read('README.md'),
    gitignore,
    files: await listRepoFiles(root),
    packageManager: detectPackageManager(root)
  };
}

// ---------- Instructions ----------

function instructionsGroup(repo) {
  const files = repo.instructionFiles;
  const subject = files.map((file) => file.name).join(', ');
  const exists = files.length > 0
    ? pass('Instruction file exists')
    : fail('Instruction file exists', ['No AGENTS.md or CLAUDE.md: an agent starts with no project rules.']);

  if (files.length === 0) {
    return group('Instructions', 'none', [
      exists,
      skip('Every command it names exists', 'no instruction file'),
      skip('Every path it names exists', 'no instruction file'),
      skip('No template text left', 'no instruction file')
    ]);
  }

  const commandEvidence = [];
  const pathEvidence = [];
  for (const file of files) {
    for (const ref of references(file)) {
      if (ref.kind === 'script') {
        const problem = missingScript(repo, ref.manager, ref.script);
        if (problem) commandEvidence.push(`${file.name}:${ref.line} names \`${ref.text}\`, but ${problem}`);
      } else if (ref.kind === 'file') {
        if (!existsSync(path.join(repo.root, ref.file))) {
          commandEvidence.push(`${file.name}:${ref.line} names \`${ref.text}\`, which does not exist`);
        }
      } else if (ref.kind === 'path' && !ref.hedged && pathIsChecked(repo, ref.path)) {
        if (!pathExists(repo, ref.path)) {
          pathEvidence.push(`${file.name}:${ref.line} names ${ref.path}, which does not exist`);
        }
      }
    }
  }

  return group('Instructions', subject, [
    exists,
    result('Every command it names exists', commandEvidence),
    result('Every path it names exists', pathEvidence),
    result('No template text left', files.flatMap(templateEvidence))
  ]);
}

// Yields commands (npm scripts, files to run) and repo paths named in a markdown file.
function* references(file) {
  const lines = file.text.split('\n');
  let fence = null;
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const line = index + 1;
    const fenceMatch = /^\s*(```|~~~)\s*([\w-]*)/.exec(raw);
    if (fenceMatch) {
      fence = fence === null ? fenceMatch[2].toLowerCase() : null;
      continue;
    }
    if (ELSEWHERE_LINE.test(raw)) continue;
    if (fence !== null) {
      if (!SHELL_FENCES.has(fence)) continue;
      const command = parseCommand(raw.trim().replace(/^\$\s+/, ''));
      if (command) yield { ...command, line };
      for (const match of raw.matchAll(/(?:^|\s)(\.\/[\w./-]+\w)/g)) {
        if (!command || command.file !== match[1].slice(2)) {
          yield { kind: 'file', text: match[1], file: match[1].slice(2), line };
        }
      }
      continue;
    }
    if (/^\s*@/.test(raw)) continue;
    const hedged = HEDGED_LINE.test(raw);
    for (const match of raw.matchAll(/`([^`\n]+)`/g)) {
      const token = match[1].trim();
      const command = parseCommand(token);
      if (command) {
        yield { ...command, line };
        continue;
      }
      const candidate = asPath(token);
      const branch = BRANCH_BEFORE.test(raw.slice(Math.max(0, match.index - 30), match.index));
      if (candidate && !branch) yield { kind: 'path', path: candidate, hedged, line };
    }
    for (const match of raw.matchAll(/\]\(([^)\s]+)\)/g)) {
      const candidate = asPath(match[1]);
      if (candidate) yield { kind: 'path', path: candidate, hedged, line };
    }
  }
}

function parseCommand(text) {
  let match = /^(npm|pnpm|yarn|bun)\s+(?:run|run-script)\s+([\w:.-]+)/.exec(text);
  if (match) return { kind: 'script', text: match[0], manager: match[1], script: match[2] };
  match = /^(npm|pnpm|yarn)\s+(?:test|t)(?=\s|$)/.exec(text);
  if (match) return { kind: 'script', text: match[0], manager: match[1], script: 'test' };
  match = /^(?:bash|sh|zsh)\s+([^\s-]\S*)/.exec(text);
  if (match) return fileCommand(match[0], match[1]);
  match = /^(?:node|python3?|tsx|ts-node|deno run|ruby|perl)\s+([^\s-]\S*)/.exec(text);
  if (match && (match[1].includes('/') || /\.\w+$/.test(match[1]))) return fileCommand(match[0], match[1]);
  match = /^\.\/([\w./-]+\w)/.exec(text);
  if (match) return fileCommand(match[0], match[1]);
  return null;
}

function fileCommand(text, file) {
  if (/[$<>*{}]/.test(file)) return null;
  return { kind: 'file', text, file: file.replace(/^\.\//, '') };
}

function asPath(token) {
  let candidate = token.replace(/#.*$/, '');
  if (!candidate || NOT_A_PATH.test(candidate)) return null;
  if (/^(\/|~|https?:|mailto:|-)/.test(candidate)) return null;
  candidate = candidate.replace(/^\.\//, '');
  if (!candidate.includes('/') || candidate.startsWith('../')) return null;
  return candidate.replace(/\/+$/, '');
}

// A path is checked only when its first folder exists and is not generated or ignored,
// so prose such as pass/fail or example.com/docs is never reported.
function pathIsChecked(repo, candidate) {
  const first = candidate.split('/')[0];
  if (GENERATED_DIRS.has(first)) return false;
  if (repo.gitignore.some((entry) => candidate === entry || candidate.startsWith(`${entry}/`) || first === entry)) return false;
  const full = path.join(repo.root, first);
  return existsSync(full) && statSync(full).isDirectory();
}

// A path that exists under a subfolder is a per-package convention such as tests/it/main.rs.
function pathExists(repo, candidate) {
  if (existsSync(path.join(repo.root, candidate))) return true;
  return repo.files.some((file) => file.endsWith(`/${candidate}`) || file.includes(`/${candidate}/`));
}

function missingScript(repo, manager, script) {
  if (repo.packageJsonError) return `package.json does not parse: ${repo.packageJsonError}`;
  if (!repo.packageJson) {
    // In a monorepo the command usually runs inside a package folder.
    return repo.files.some((file) => file.endsWith('/package.json')) ? null : 'there is no package.json';
  }
  if (repo.packageJson.scripts?.[script]) return null;
  return `package.json has no "${script}" script`;
}

function templateEvidence(file) {
  const evidence = [];
  file.text.split('\n').forEach((text, index) => {
    const marker = TEMPLATE_MARKERS.find((item) => text.includes(item));
    if (marker && evidence.length < 3) {
      evidence.push(`${file.name}:${index + 1} still has template text: ${marker}`);
    }
  });
  return evidence;
}

// ---------- Check command ----------

function findCheckCommand(repo) {
  if (repo.initSh !== null) return { command: './init.sh', source: 'init.sh', script: repo.initSh, kind: 'shell' };
  const scripts = repo.packageJson?.scripts ?? {};
  const pm = repo.packageManager;
  if (scripts.check) return { command: pm === 'yarn' ? 'yarn check' : `${pm} run check`, source: 'package.json "check"', script: scripts.check, kind: 'npm' };
  if (scripts.test) return { command: `${pm} test`, source: 'package.json "test"', script: scripts.test, kind: 'npm' };
  const testScript = Object.keys(scripts).find((name) => name.startsWith('test:'));
  if (testScript) return { command: `${pm} run ${testScript}`, source: `package.json "${testScript}"`, script: scripts[testScript], kind: 'npm' };
  const has = (name) => repo.files.includes(name);
  // pytest fails when it collects no tests, so without test files it is not a check.
  if ((has('pyproject.toml') || has('requirements.txt') || has('setup.py')) && repo.files.some(isTestFile)) return { command: 'python -m pytest', kind: 'stack' };
  if (has('go.mod')) return { command: 'go test ./...', kind: 'stack' };
  if (has('Cargo.toml')) return { command: 'cargo test', kind: 'stack' };
  const target = /^(check|test):/m.exec(repo.makefile || '');
  if (target) return { command: `make ${target[1]}`, kind: 'stack' };
  return null;
}

function checkCommandGroup(repo, { run }) {
  const found = findCheckCommand(repo);
  const testFiles = repo.files.filter(isTestFile);
  const testsExist = testFiles.length > 0
    ? pass('At least one test file exists')
    : fail('At least one test file exists', ['No test files found (test/, tests/, __tests__/, *.test.*, *.spec.*, *_test.*).']);

  if (!found) {
    const weaker = ['lint', 'typecheck', 'type-check', 'build'].filter((name) => repo.packageJson?.scripts?.[name]);
    const evidence = weaker.length
      ? `package.json has ${weaker.map((name) => `"${name}"`).join(', ')} but no "test" or "check" script. They catch syntax and type errors, not wrong behavior.`
      : 'No init.sh, no "check" or "test" script in package.json, and no test command for this kind of project.';
    const group_ = group('Check command', 'none found', [
      fail('A check command is found', [evidence]),
      skip('It runs something real', 'no check command'),
      skip('A failing step stops it', 'no check command'),
      testsExist,
      skip('The check command passes', 'no check command')
    ]);
    return { ...group_, command: null };
  }

  const checks = [
    pass('A check command is found'),
    result('It runs something real', realEvidence(found)),
    result('A failing step stops it', stopsEvidence(found)),
    testsExist,
    run ? runCheck(repo, found) : skip('The check command passes', 'run validate with --run to execute it')
  ];
  return { ...group('Check command', found.command, checks), command: found.command };
}

function realEvidence(found) {
  if (found.kind === 'shell') {
    return meaningfulLines(found.script).some(isRealLine)
      ? []
      : ['init.sh only prints text: it runs no command, so it cannot fail when the code is wrong.'];
  }
  if (found.kind === 'npm') {
    if (NPM_PLACEHOLDER.test(found.script)) {
      return [`${found.source} is npm's default placeholder: "${found.script}".`];
    }
    if (/^\s*echo\b[^&|;]*$/.test(found.script)) {
      return [`${found.source} only prints text: "${found.script}".`];
    }
  }
  return [];
}

function stopsEvidence(found) {
  if (found.kind === 'shell') {
    if (/^\s*set\s+-[a-z]*e/m.test(found.script) || /^\s*set\s+-o\s+errexit/m.test(found.script)) return [];
    if (meaningfulLines(found.script).length <= 1) return [];
    return ['init.sh has no "set -e": when a step fails, the script goes on and can still exit 0.'];
  }
  if (found.kind === 'npm' && /;/.test(found.script)) {
    return [`${found.source} joins steps with ";", so only the last step decides the exit code. Use "&&".`];
  }
  return [];
}

function meaningfulLines(script) {
  return script
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !/^set\s/.test(line));
}

function isRealLine(line) {
  if (/^(echo|printf|cd|export|trap|exit|true|:|fi|done|else|then|esac|}|\{|local)\b/.test(line)) return false;
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) return false;
  return true;
}

function runCheck(repo, found) {
  const title = `The check command passes (${found.command})`;
  const outcome = found.kind === 'shell'
    ? spawnSync('bash', ['init.sh'], { cwd: repo.root, encoding: 'utf8', timeout: RUN_TIMEOUT_MS })
    : spawnSync(found.command, { cwd: repo.root, encoding: 'utf8', shell: true, timeout: RUN_TIMEOUT_MS });
  if (outcome.status === 0) return pass(title);
  const reason = outcome.error
    ? `${found.command} did not finish: ${outcome.error.message}`
    : `${found.command} exited with code ${outcome.status ?? outcome.signal}`;
  const tail = `${outcome.stdout || ''}${outcome.stderr || ''}`
    .split('\n')
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .slice(-3)
    .map((line) => `  ${line}`);
  return fail(title, [reason, ...tail]);
}

// ---------- Pending work ----------

function pendingWorkGroup(repo) {
  if (repo.tracking.length === 0) {
    return {
      ...group('Pending work', 'none', []),
      status: 'skipped',
      reason: 'no progress.md, feature_list.json or session-handoff.md'
    };
  }

  const subject = repo.tracking.map((file) => file.name).join(', ');
  const featureList = repo.tracking.find((file) => file.name === 'feature_list.json' || file.name === 'feature-list.json');
  const docs = [...repo.instructionFiles.map((file) => file.text), repo.readme || ''].join('\n');
  const named = repo.tracking.some((file) => docs.includes(file.name));

  return group('Pending work', subject, [
    result('No template text left', repo.tracking.flatMap(templateEvidence)),
    featureList
      ? result('The feature list is valid', featureListEvidence(featureList))
      : skip('The feature list is valid', 'no feature list'),
    named
      ? pass('The instructions or README name it')
      : fail('The instructions or README name it', [`${subject}: not named in AGENTS.md, CLAUDE.md or README.md, so a new session will not look for it.`])
  ]);
}

function featureListEvidence(file) {
  let parsed;
  try {
    parsed = JSON.parse(file.text);
  } catch (error) {
    return [`${file.name} is not valid JSON: ${error.message}`];
  }
  if (!Array.isArray(parsed.features)) return [`${file.name} has no "features" list.`];
  return parsed.features
    .map((feature, index) => {
      const missing = ['id', 'status'].filter((key) => typeof feature?.[key] !== 'string' || !feature[key]);
      return missing.length ? `${file.name}: feature ${index + 1} has no ${missing.join(' or ')}` : null;
    })
    .filter(Boolean)
    .slice(0, 5);
}

// ---------- Shapes ----------

function pass(title) {
  return { title, status: 'pass', evidence: [] };
}

function fail(title, evidence) {
  return { title, status: 'fail', evidence };
}

function skip(title, reason) {
  return { title, status: 'skip', evidence: [], reason };
}

function result(title, evidence) {
  return evidence.length ? fail(title, evidence) : pass(title);
}

function group(title, subject, checks) {
  return { title, subject, status: 'applies', checks };
}

// ---------- Output ----------

export function formatAssessment(result, root = '.') {
  const lines = [`Harness validation for ${root}`];
  if (result.nothingToValidate) {
    lines.push('Nothing to validate: no AGENTS.md or CLAUDE.md, and no check command.');
    lines.push('Overall: 0/100');
    return lines.join('\n');
  }

  lines.push(`Overall: ${result.overall}/100 (${result.passed} of ${result.applicable} checks passed)`);
  if (result.capped) {
    lines.push('Capped at 49: without a check command that runs something, nothing else can be trusted.');
  }
  lines.push('');

  for (const item of Object.values(result.groups)) {
    if (item.status === 'skipped') {
      lines.push(`${item.title}: skipped (${item.reason})`, '');
      continue;
    }
    lines.push(`${item.title} (${item.subject})`);
    for (const check of item.checks) {
      const label = check.status === 'skip' ? `SKIP ${check.title} (${check.reason})` : `${check.status.toUpperCase()} ${check.title}`;
      lines.push(`  ${label}`);
      for (const evidence of check.evidence) lines.push(`       ${evidence}`);
    }
    lines.push('');
  }

  for (const item of result.notChecked) lines.push(`Not checked: ${item}`);
  return lines.join('\n');
}

export function assessmentHtml(result, title = 'Harness validation') {
  const sections = result.nothingToValidate
    ? '<section><p>Nothing to validate: no AGENTS.md or CLAUDE.md, and no check command.</p></section>'
    : Object.values(result.groups).map((item) => {
      if (item.status === 'skipped') {
        return `<section><h2>${escapeHtml(item.title)}</h2><p class="skip">Skipped: ${escapeHtml(item.reason)}</p></section>`;
      }
      const checks = item.checks.map((check) => {
        const label = check.status === 'skip' ? `SKIP ${check.title} (${check.reason})` : `${check.status.toUpperCase()} ${check.title}`;
        const evidence = check.evidence.length
          ? `<ul class="evidence">${check.evidence.map((line) => `<li>${escapeHtml(line.trim())}</li>`).join('')}</ul>`
          : '';
        return `<li class="${check.status}">${escapeHtml(label)}${evidence}</li>`;
      }).join('');
      return `<section><h2>${escapeHtml(item.title)} <span>${escapeHtml(item.subject)}</span></h2><ul>${checks}</ul></section>`;
    }).join('\n');

  const notChecked = result.notChecked.map((item) => `<li>Not checked: ${escapeHtml(item)}</li>`).join('');
  const summary = result.nothingToValidate
    ? 'Overall 0/100'
    : `Overall ${result.overall}/100 · ${result.passed} of ${result.applicable} checks passed${result.capped ? ' · capped at 49' : ''}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 32px; color: #172026; background: #f7f8fa; }
    main { max-width: 880px; margin: 0 auto; }
    h1 { margin: 0 0 8px; font-size: 30px; }
    .summary { font-size: 20px; margin: 12px 0 24px; }
    section { background: white; border: 1px solid #d9dee5; border-radius: 8px; margin: 14px 0; padding: 16px 18px; }
    h2 { margin: 0 0 10px; font-size: 19px; display: flex; justify-content: space-between; gap: 12px; }
    h2 span { font-weight: 400; color: #56616c; font-size: 15px; }
    ul { margin: 0; padding-left: 20px; }
    li { margin: 6px 0; }
    .pass { color: #126c43; }
    .fail { color: #a23020; }
    .skip { color: #56616c; }
    .evidence { color: #172026; font-family: ui-monospace, Menlo, monospace; font-size: 13px; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p class="summary">${escapeHtml(summary)}</p>
    ${sections}
    <section><ul class="skip">${notChecked}</ul></section>
  </main>
</body>
</html>
`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
