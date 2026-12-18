import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SKILL_ROOT, exists } from './harness-utils.mjs';
import {
  IDE_IDS,
  IDE_TARGETS,
  parseIdeList,
  resolveInstallDestinations
} from './ide-targets.mjs';

export const SKILLS_SOURCE_DIR = path.join(SKILL_ROOT, 'skills');
export const PACKAGE_VERSION = JSON.parse(readFileSync(path.join(SKILL_ROOT, 'package.json'), 'utf8')).version;

// Written into every installed skill folder: the version it came from, and a hash of its
// files at that moment, so a later run can tell an old copy from one the user edited.
export const STAMP_FILE = '.harness-skills.json';

export const STATES = {
  current: 'up to date',
  older: 'older',
  edited: 'edited locally',
  missing: 'not installed'
};

export async function hashSkillDir(dir) {
  const hash = createHash('sha256');
  async function walk(current, relative) {
    const entries = (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const rel = relative ? `${relative}/${entry.name}` : entry.name;
      if (rel === STAMP_FILE) continue;
      if (entry.isDirectory()) {
        await walk(path.join(current, entry.name), rel);
      } else if (entry.isFile()) {
        hash.update(`${rel}\0`);
        hash.update(await readFile(path.join(current, entry.name)));
        hash.update('\0');
      }
    }
  }
  await walk(dir, '');
  return hash.digest('hex');
}

async function readStamp(dir) {
  try {
    return JSON.parse(await readFile(path.join(dir, STAMP_FILE), 'utf8'));
  } catch {
    return null;
  }
}

// What is in the folder compared with the copy in this package.
export async function skillState(skillName, dest) {
  const target = path.join(dest, skillName);
  if (!await exists(path.join(target, 'SKILL.md'))) {
    return { state: STATES.missing, installedVersion: null };
  }
  const stamp = await readStamp(target);
  const installedHash = await hashSkillDir(target);
  const installedVersion = typeof stamp?.version === 'string' ? stamp.version : null;
  if (installedHash === await hashSkillDir(path.join(SKILLS_SOURCE_DIR, skillName))) {
    return { state: STATES.current, installedVersion, stamped: Boolean(stamp) };
  }
  if (stamp?.hash && stamp.hash !== installedHash) {
    return { state: STATES.edited, installedVersion };
  }
  return { state: STATES.older, installedVersion };
}

// Replaces the folder, so files that a newer version dropped do not linger.
async function writeSkill(skillName, dest) {
  const source = path.join(SKILLS_SOURCE_DIR, skillName);
  const target = path.join(dest, skillName);
  await rm(target, { recursive: true, force: true });
  await cp(source, target, { recursive: true });
  await writeStampFile(target);
}

async function writeStampFile(target) {
  const stamp = { version: PACKAGE_VERSION, hash: await hashSkillDir(target) };
  await writeFile(path.join(target, STAMP_FILE), `${JSON.stringify(stamp, null, 2)}\n`);
}

export { IDE_IDS, IDE_TARGETS, parseIdeList };

export function defaultGlobalSkillsDir(ide = 'cursor') {
  return IDE_TARGETS[ide]?.globalDir() || IDE_TARGETS.cursor.globalDir();
}

export function defaultProjectSkillsDir(cwd = process.cwd(), ide = 'cursor') {
  return IDE_TARGETS[ide]?.projectDir(cwd) || IDE_TARGETS.cursor.projectDir(cwd);
}

export async function listAvailableSkills() {
  const entries = await readdir(SKILLS_SOURCE_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export async function installSkills(options = {}) {
  const cwd = options.cwd || process.cwd();
  const project = Boolean(options.project);
  const force = Boolean(options.force);
  const ides = parseIdeList(options.ide ?? options.ides ?? 'all');
  const destinations = resolveInstallDestinations({
    ides,
    project,
    cwd,
    dest: options.dest
  });

  const selected = await selectSkills(options.skills);

  const installs = [];

  for (const destination of destinations) {
    const dest = destination.path;
    const results = [];

    for (const skillName of selected) {
      const target = path.join(dest, skillName);
      if (!force && await exists(path.join(target, 'SKILL.md'))) {
        const { state } = await skillState(skillName, dest);
        results.push({ skill: skillName, path: target, status: 'skipped', reason: state === STATES.current ? 'up to date' : state, state });
        continue;
      }
      await writeSkill(skillName, dest);
      results.push({ skill: skillName, path: target, status: 'written', state: STATES.current });
    }

    installs.push({
      ide: destination.ide,
      label: destination.label,
      dest,
      invokeHint: destination.invokeHint,
      selected,
      results,
      scope: project ? 'project' : 'global'
    });
  }

  return {
    ides,
    installs,
    scope: project ? 'project' : 'global',
    selected,
    // Backward-compatible fields for single-destination callers
    dest: installs[0]?.dest,
    results: installs[0]?.results ?? []
  };
}

async function selectSkills(value) {
  const available = await listAvailableSkills();
  if (!value) return available;
  return String(value).split(',').map((name) => name.trim()).filter(Boolean).map((name) => {
    if (!available.includes(name)) {
      throw new Error(`Unknown skill "${name}". Available: ${available.join(', ')}`);
    }
    return name;
  });
}

function destinationsFor(options) {
  return resolveInstallDestinations({
    ides: parseIdeList(options.ide ?? options.ides ?? 'all'),
    project: Boolean(options.project),
    cwd: options.cwd || process.cwd(),
    dest: options.dest
  });
}

// Replaces installed skills from this package that differ from the packaged copy.
// Skills that are not installed stay that way; edited ones are kept unless force.
export async function updateSkills(options = {}) {
  const selected = await selectSkills(options.skills);
  const force = Boolean(options.force);
  const updates = [];
  for (const destination of destinationsFor(options)) {
    const results = [];
    for (const skill of selected) {
      const { state, installedVersion, stamped } = await skillState(skill, destination.path);
      if (state === STATES.missing) {
        results.push({ skill, status: 'not installed' });
      } else if (state === STATES.current) {
        if (!stamped) await writeStampFile(path.join(destination.path, skill));
        results.push({ skill, status: 'up to date' });
      } else if (state === STATES.edited && !force) {
        results.push({ skill, status: 'kept (edited locally)' });
      } else {
        await writeSkill(skill, destination.path);
        results.push({ skill, status: `updated ${installedVersion ?? '(version unknown)'} → ${PACKAGE_VERSION}`, updated: true });
      }
    }
    updates.push({ ...destination, results });
  }
  return { version: PACKAGE_VERSION, updates };
}

export async function skillsStatus(options = {}) {
  const selected = await selectSkills(options.skills);
  const destinations = [];
  for (const destination of destinationsFor(options)) {
    const skills = [];
    for (const skill of selected) {
      const { state, installedVersion } = await skillState(skill, destination.path);
      skills.push({ skill, state, installedVersion });
    }
    destinations.push({ ide: destination.ide, label: destination.label, path: destination.path, skills });
  }
  return { version: PACKAGE_VERSION, destinations };
}
