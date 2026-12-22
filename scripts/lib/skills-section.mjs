import { readFileSync } from 'node:fs';
import { mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TEMPLATE_DIR, exists } from './harness-utils.mjs';
import { IDE_IDS, IDE_TARGETS, resolveInstallDestinations } from './ide-targets.mjs';
import { listAvailableSkills } from './install-skills.mjs';
import { listInstalledCatalogSkills } from './uninstall-skills.mjs';

// The section that makes agents check the skills on every task, in the user's own
// instruction file. Everything here changes that section only, never the text around it.

export const SECTION = readFileSync(path.join(TEMPLATE_DIR, 'skills-pointer.md'), 'utf8').trim();

// Earlier texts of the section, which `update` replaces. When templates/skills-pointer.md
// changes, add the old text here. Any other text was edited by the user, and is kept.
const EARLIER_SECTIONS = [
  SECTION.replace(' say and run the checks they name. In the reply, say which checks you ran and what they showed.', ' say.')
];

export const SECTION_STATES = {
  current: 'up to date',
  older: 'older',
  edited: 'edited locally',
  missing: 'not found'
};

// The heading, the line that names the skills, and the bullets that follow.
const SECTION_PATTERN = /^## Skills[ \t]*\r?\n(?:[ \t]*\r?\n)*Working rules for agents live in the harness skills[^\n]*(?:\n[ \t]*\r?(?=\n))*(?:\n[-*] [^\n]*)*/m;

function findSection(text) {
  const match = SECTION_PATTERN.exec(text);
  if (!match) return { state: SECTION_STATES.missing };
  const found = match[0].replaceAll('\r\n', '\n').trim();
  const state = found === SECTION
    ? SECTION_STATES.current
    : EARLIER_SECTIONS.includes(found) ? SECTION_STATES.older : SECTION_STATES.edited;
  return { state, start: match.index, end: match.index + match[0].trimEnd().length };
}

const readIfExists = async (file) => (await exists(file) ? readFile(file, 'utf8') : '');

// Codex reads AGENTS.override.md instead of AGENTS.md when it has any text.
async function codexFile(dir) {
  const override = path.join(dir, 'AGENTS.override.md');
  return (await readIfExists(override)).trim() ? override : path.join(dir, 'AGENTS.md');
}

// Claude Code reads AGENTS.md only through an import, or when there is no CLAUDE.md.
async function claudeProjectFile(cwd, ides) {
  const agents = path.join(cwd, 'AGENTS.md');
  for (const file of [path.join(cwd, 'CLAUDE.md'), path.join(cwd, '.claude', 'CLAUDE.md')]) {
    if (!await exists(file)) continue;
    const imports = [...(await readFile(file, 'utf8')).matchAll(/(?:^|\s)@(\S*AGENTS\.md)\b/g)];
    return imports.some(([, target]) => path.resolve(path.dirname(file), target) === agents) ? agents : file;
  }
  const onlyClaude = ides.every((ide) => ide === 'claude');
  return onlyClaude && !await exists(agents) ? path.join(cwd, 'CLAUDE.md') : agents;
}

async function fileFor(ide, { project, cwd, ides }) {
  if (project) {
    if (ide === 'claude') return claudeProjectFile(cwd, ides);
    return ide === 'codex' ? codexFile(cwd) : path.join(cwd, 'AGENTS.md');
  }
  const home = path.dirname(IDE_TARGETS[ide].globalDir());
  if (ide === 'claude') return path.join(home, 'CLAUDE.md');
  if (ide === 'codex') return codexFile(home);
  return null; // Cursor keeps its global rules in its settings, not in a file.
}

/**
 * The instruction files the given tools read, each once, with the state of the
 * section in it. `withoutFile` lists the tools that have no such file.
 */
export async function sectionTargets({ ides, project = false, cwd = process.cwd(), dest }) {
  if (dest) return { targets: [], withoutFile: ['Custom'] };
  const byRealPath = new Map();
  const withoutFile = [];
  for (const ide of ides) {
    const file = await fileFor(ide, { project, cwd, ides });
    if (!file) {
      withoutFile.push(IDE_TARGETS[ide].label);
      continue;
    }
    const key = await exists(file) ? await realpath(file) : file;
    if (byRealPath.has(key)) {
      byRealPath.get(key).ides.push(ide);
      continue;
    }
    byRealPath.set(key, { file, realPath: key, ides: [ide], state: findSection(await readIfExists(file)).state });
  }
  return { targets: [...byRealPath.values()], withoutFile };
}

/** Adds the section at the end of the file when it is missing. Creates the file if needed. */
export async function addSection(file) {
  const text = await readIfExists(file);
  const { state } = findSection(text);
  if (state !== SECTION_STATES.missing) return state;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const gap = !text.trim() ? '' : text.endsWith(`${eol}${eol}`) ? '' : text.endsWith(eol) ? eol : `${eol}${eol}`;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${text}${gap}${SECTION.replaceAll('\n', eol)}${eol}`);
  return 'added';
}

/** Brings an earlier text of the section to the current one. An edited one only with force. */
export async function updateSection(file, { force = false } = {}) {
  const text = await readIfExists(file);
  const { state, start, end } = findSection(text);
  if (state === SECTION_STATES.edited && !force) return 'kept (edited locally)';
  if (state !== SECTION_STATES.older && state !== SECTION_STATES.edited) return state;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  await writeFile(file, text.slice(0, start) + SECTION.replaceAll('\n', eol) + text.slice(end));
  return 'updated';
}

/** Removes the section, and the file when nothing else was in it. An edited section stays. */
export async function removeSection(file) {
  const text = await readIfExists(file);
  const { state, start, end } = findSection(text);
  if (state === SECTION_STATES.missing) return state;
  if (state === SECTION_STATES.edited) return 'kept (edited locally)';
  const before = text.slice(0, start);
  const after = text.slice(end).replace(/^(?:[ \t]*\r?\n)+/, '');
  if (!before.trim() && !after.trim()) {
    await unlink(file);
    return 'removed (the file had nothing else)';
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  await writeFile(file, after ? before + after : `${before.trimEnd()}${eol}`);
  return 'removed';
}

/** The given tools that have at least one skill of this package installed. */
export async function idesWithSkills({ ides = IDE_IDS, project = false, cwd = process.cwd() }) {
  const catalog = await listAvailableSkills();
  const found = [];
  for (const { ide, path: dir } of resolveInstallDestinations({ ides, project, cwd })) {
    if ((await listInstalledCatalogSkills(dir, catalog)).length > 0) found.push(ide);
  }
  return found;
}

/**
 * After an uninstall: removes the section from the files that no tool with skills
 * reads any more. A project's section also serves skills installed for all projects.
 */
export async function removeUnusedSections({ ides, project = false, cwd = process.cwd(), dest }) {
  const { targets } = await sectionTargets({ ides, project, cwd, dest });
  const left = [...await idesWithSkills({ project, cwd }), ...(project ? await idesWithSkills({ cwd }) : [])];
  const { targets: inUse } = await sectionTargets({ ides: [...new Set(left)], project, cwd });
  const results = [];
  for (const { file, realPath, state } of targets) {
    if (state === SECTION_STATES.missing) continue;
    const used = inUse.some((target) => target.realPath === realPath);
    results.push({ file, status: used ? 'kept (other installed skills use it)' : await removeSection(realPath) });
  }
  return results;
}
