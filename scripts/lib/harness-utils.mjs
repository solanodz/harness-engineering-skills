import { existsSync } from 'node:fs';
import { access, chmod, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TEMPLATE_DIR = path.join(SKILL_ROOT, 'templates');

export function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '-y') {
      args.y = true;
      continue;
    }
    if (!token.startsWith('--')) {
      args._.push(token);
      continue;
    }
    const [rawKey, inlineValue] = token.slice(2).split('=', 2);
    const key = rawKey.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    if (inlineValue !== undefined) {
      args[key] = inlineValue;
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      args[key] = argv[i + 1];
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

export async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readText(filePath) {
  return readFile(filePath, 'utf8');
}

export async function readJson(filePath) {
  return JSON.parse(await readText(filePath));
}

export async function writeText(filePath, contents) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, contents, 'utf8');
}

export async function copyTemplate(templateName, targetPath, replacements = {}, { force = false } = {}) {
  if (!force && await exists(targetPath)) {
    return { path: targetPath, status: 'skipped', reason: 'exists' };
  }

  let contents = await readText(path.join(TEMPLATE_DIR, templateName));
  for (const [key, value] of Object.entries(replacements)) {
    contents = contents.split(`{{${key}}}`).join(value);
  }
  await writeText(targetPath, contents);
  if (templateName.endsWith('.sh')) {
    await chmod(targetPath, 0o755);
  }
  return { path: targetPath, status: 'written' };
}

export function detectPackageManager(root, explicit) {
  if (explicit) return explicit;
  if (existsSync(path.join(root, 'bun.lockb')) || existsSync(path.join(root, 'bun.lock'))) return 'bun';
  if (existsSync(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(path.join(root, 'yarn.lock'))) return 'yarn';
  return 'npm';
}

export async function detectProject(root) {
  const files = await listRepoFiles(root);
  const has = (name) => files.some((file) => file === name || file.endsWith(`/${name}`));
  const hasPrefix = (prefix) => files.some((file) => file.startsWith(prefix));
  const packageJsonPath = path.join(root, 'package.json');
  const packageJson = await exists(packageJsonPath).then((ok) => ok ? readJson(packageJsonPath) : null);

  let stack = 'generic';
  if (packageJson) {
    const deps = { ...packageJson.dependencies, ...packageJson.devDependencies };
    if (deps.react || hasPrefix('src/renderer')) stack = 'typescript-react';
    else if (deps.typescript || has('tsconfig.json')) stack = 'typescript';
    else stack = 'node';
  } else if (has('pyproject.toml') || has('requirements.txt')) {
    stack = 'python';
  } else if (has('go.mod')) {
    stack = 'go';
  } else if (has('Cargo.toml')) {
    stack = 'rust';
  } else if (has('pom.xml')) {
    stack = 'java-maven';
  } else if (has('build.gradle') || has('build.gradle.kts')) {
    stack = 'java-gradle';
  } else if (files.some((file) => file.endsWith('.csproj') || file.endsWith('.sln'))) {
    stack = 'dotnet';
  }

  return {
    root,
    stack,
    packageJson,
    files,
    packageManager: detectPackageManager(root)
  };
}

export const GENERATED_DIRS = new Set(['dist', 'build', 'out', '.next', 'coverage', 'node_modules', 'tmp', '.cache', 'target', 'vendor', 'venv', '__pycache__']);
const MAX_FILES = 50000;
const MAX_FILES_PER_FOLDER = 1000;

// Hidden folders (package stores, tool caches) and build output are skipped, and each
// folder adds at most a fixed number of files: a data folder with tens of thousands of
// files must not use up the budget before the folder that holds the tests.
export async function listRepoFiles(root, { maxFiles = MAX_FILES, perFolder = MAX_FILES_PER_FOLDER } = {}) {
  const files = [];
  async function walk(dir, relative) {
    if (files.length >= maxFiles) return;
    let entries = [];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const folders = [];
    let added = 0;
    for (const entry of entries) {
      const rel = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.') && !GENERATED_DIRS.has(entry.name)) folders.push([entry.name, rel]);
      } else if (entry.isFile() && added < perFolder && files.length < maxFiles) {
        files.push(rel);
        added += 1;
      }
    }
    for (const [name, rel] of folders) await walk(path.join(dir, name), rel);
  }
  await walk(root, '');
  return files.sort();
}

export function isTestFile(file) {
  return /(^|\/)(test|tests|__tests__|spec)\//.test(file)
    || /\.(test|spec)\.[a-z]+$/.test(file)
    || /_test\.(go|py)$/.test(file)
    || /(^|\/)test_[^/]+\.py$/.test(file);
}

const NPM_PLACEHOLDER_TEST = /no test specified/;

// Commands that can fail when the code is wrong. Empty when none is found: an install
// step alone checks nothing.
export function verificationCommands(project, explicitPackageManager) {
  const pm = explicitPackageManager || project.packageManager || 'npm';
  const scripts = project.packageJson?.scripts ?? {};
  const run = (script) => (pm === 'npm' ? `npm run ${script}` : pm === 'yarn' ? `yarn ${script}` : `${pm} run ${script}`);

  // pytest exits with an error when it collects no tests, so init.sh would never pass.
  if (project.stack === 'python') return project.files?.some(isTestFile) ? ['python -m pytest'] : [];
  if (project.stack === 'go') return ['go test ./...'];
  if (project.stack === 'rust') return ['cargo test'];
  if (project.stack === 'java-maven') return ['mvn test'];
  if (project.stack === 'java-gradle') return ['./gradlew test'];
  if (project.stack === 'dotnet') return ['dotnet test'];
  if (!project.packageJson) return [];

  const test = scripts.test && !NPM_PLACEHOLDER_TEST.test(scripts.test) ? (pm === 'npm' ? 'npm test' : `${pm} test`) : null;
  const checks = dedupe([
    scripts.check ? run('check') : null,
    scripts.typecheck ? run('typecheck') : null,
    scripts['type-check'] ? run('type-check') : null,
    scripts.lint ? run('lint') : null,
    test,
    scripts.build ? run('build') : null
  ].filter(Boolean));
  if (checks.length === 0) return [];

  const pkg = project.packageJson;
  const hasDependencies = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length > 0;
  const install = pm === 'npm' ? 'npm install' : `${pm} install`;
  return hasDependencies ? [install, ...checks] : checks;
}

export function initScriptFromCommands(commands, { tracking = false } = {}) {
  const body = commands.map((command) => `echo "=== ${escapeForEcho(command)} ==="\n${command}`).join('\n\n');
  const pending = tracking ? '\necho "Pending work: progress.md and feature_list.json"' : '';
  return `#!/bin/bash
set -e
cd "$(dirname "$0")"

${body}

echo ""
echo "All checks passed"${pending}
`;
}

function escapeForEcho(value) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('$', '\\$').replaceAll('`', '\\`');
}

export function dedupe(values) {
  return [...new Set(values)];
}
