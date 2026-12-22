import os from 'node:os';
import path from 'node:path';
import {
  c,
  printBanner,
  printBox,
  promptConfirm,
  promptMultiselect,
  promptSelect
} from './cli-ui.mjs';
import { formatSkillOption } from './skill-catalog.mjs';
import {
  IDE_IDS,
  IDE_TARGETS,
  defaultGlobalSkillsDir,
  defaultProjectSkillsDir,
  listAvailableSkills,
  parseIdeList
} from './install-skills.mjs';
import { resolveInstallDestinations } from './ide-targets.mjs';
import { SECTION, SECTION_STATES, addSection, sectionTargets } from './skills-section.mjs';

export async function resolveInstallOptions(args, { version } = {}) {
  const available = await listAvailableSkills();
  const skillOptions = available.map((name) => {
    const option = formatSkillOption(name);
    return {
      value: name,
      label: `${option.label} ${c.dim(`(${name})`)}`,
      hint: option.hint
    };
  });

  const nonInteractive = Boolean(
    args.yes
    || args.y
    || args.noInteractive
    || args.skills
    || process.env.CI
  );

  if (nonInteractive) {
    const ides = parseIdeList(args.ide ?? 'all');
    return {
      dest: args.dest,
      project: Boolean(args.project),
      ides,
      skills: args.skills ? String(args.skills) : available.join(','),
      force: Boolean(args.force),
      section: Boolean(args.section) && !args.noSection,
      interactive: false
    };
  }

  printBanner(version);

  let ides = parseIdeList(args.ide ?? 'all');
  if (!args.ide && !args.dest) {
    const ideSelection = await promptMultiselect({
      message: 'Which tools should receive the skills?',
      options: IDE_IDS.map((id) => ({
        value: id,
        label: IDE_TARGETS[id].label,
        hint: IDE_TARGETS[id].globalDir()
      })),
      initialValues: IDE_IDS
    });

    if (ideSelection.length === 0) {
      throw new Error('Select at least one IDE (Cursor, Claude Code, or Codex).');
    }
    ides = ideSelection;
  }

  let project = Boolean(args.project);
  if (!args.project && !args.global && !args.dest) {
    const scope = await promptSelect({
      message: 'Use skills in all projects, or only this repo?',
      options: [
        {
          value: 'global',
          label: 'All projects',
          hint: 'Installs to each tool\'s global skills folder'
        },
        {
          value: 'project',
          label: 'This repo only',
          hint: 'Installs to .cursor, .claude, and .agents/skills here'
        }
      ],
      initialIndex: 0
    });
    project = scope === 'project';
  }

  const destinations = resolveInstallDestinations({ ides, project, dest: args.dest });
  const selectedSkills = await promptMultiselect({
    message: 'Which skills do you want? (all selected by default)',
    options: skillOptions,
    initialValues: available
  });

  if (selectedSkills.length === 0) {
    throw new Error('Select at least one skill to install.');
  }

  const destSummary = args.dest
    ? args.dest
    : destinations.map((item) => `${item.label}: ${item.path}`).join(' · ');

  // Before the last question: an Enter typed after "y" there must not answer this one.
  const section = !args.noSection && (Boolean(args.section) || await confirmSection({ ides, project, dest: args.dest }));

  const confirmed = await promptConfirm({
    message: `Install ${selectedSkills.length} skill(s) for ${destinations.length} target(s)?`,
    initial: true
  });

  if (!confirmed) {
    throw new Error('Installation cancelled.');
  }

  console.log('');
  console.log(c.dim(`  ${destSummary}`));
  console.log('');

  return {
    dest: args.dest,
    project,
    ides,
    skills: selectedSkills.join(','),
    force: Boolean(args.force),
    section,
    interactive: true
  };
}

async function confirmSection({ ides, project, dest }) {
  const { targets } = await sectionTargets({ ides, project, dest });
  const missing = targets.filter((target) => target.state === SECTION_STATES.missing);
  if (missing.length === 0) return false;
  const files = missing.map((target) => displayPath(target.file)).join(' and ');
  return promptConfirm({
    message: `Add a short Skills section to ${files}? Agents use the skills far less without it${project ? '' : ' (applies to all your projects)'}.`,
    initial: true
  });
}

export function displayPath(file, cwd = process.cwd()) {
  const relative = path.relative(cwd, file);
  if (relative && !relative.startsWith('..')) return relative;
  const home = os.homedir();
  return file.startsWith(home + path.sep) ? `~${file.slice(home.length)}` : file;
}

/** Adds the section where asked, and says what is in each file. `print` is true when some tool still needs it by hand. */
export async function installSections({ ides, project, dest, section, cwd = process.cwd() }) {
  const { targets, withoutFile } = await sectionTargets({ ides, project, dest, cwd });
  const results = [];
  for (const target of targets) {
    try {
      results.push({ file: target.file, status: section ? await addSection(target.file) : target.state });
    } catch (error) {
      results.push({ file: target.file, status: SECTION_STATES.missing, error: error.message });
    }
  }
  return { results, withoutFile, print: withoutFile.length > 0 || results.some((r) => r.status === SECTION_STATES.missing) };
}

function printSections({ results, withoutFile, print }) {
  const present = results.filter((result) => result.status !== SECTION_STATES.missing);
  for (const { file, status } of present) {
    console.log(status === 'added'
      ? `  ${c.green('✓')} Skills section added to ${displayPath(file)}`
      : `  ${c.green('✓')} Skills section in ${displayPath(file)}: ${status}`);
  }
  if (present.length > 0) console.log('');
  if (!print) return;

  const missing = results.filter((result) => result.status === SECTION_STATES.missing);
  for (const { file, error } of missing.filter((result) => result.error)) {
    console.log(c.yellow(`  Could not write ${displayPath(file)}: ${error}`));
  }
  const where = missing.length > 0 || withoutFile.includes('Custom')
    ? 'the project\'s AGENTS.md or CLAUDE.md'
    : `${withoutFile.join(' and ')}: the project's AGENTS.md, or the rules in its settings`;
  console.log(c.bold(`  Add this to ${where}, so agents check the skills on every task:`));
  console.log('');
  for (const line of SECTION.split('\n')) console.log(`    ${line}`);
  console.log('');
  if (missing.length > 0) {
    console.log(c.dim(`  Or let install add it to ${missing.map((result) => displayPath(result.file)).join(' and ')}: run it again with --section.`));
    console.log('');
  }
}

export function countOlder(installs) {
  return installs.reduce((sum, install) => sum + install.results.filter((result) => result.state === 'older').length, 0);
}

export function printInstallSuccess({ installs, selected, scope }, sections) {
  const total = selected.length * installs.length;
  const current = installs.reduce(
    (sum, install) => sum + install.results.filter((result) => result.state === 'up to date').length,
    0
  );
  const older = countOlder(installs);

  printBox(current === total ? 'Ready to use in your IDE' : 'Installed, with older skills kept', [
    `${c.green('✓')} ${current} of ${total} skills up to date (${selected.length} skill(s) × ${installs.length} target(s))`,
    `${c.green('✓')} Scope: ${scope === 'project' ? 'this repo' : 'all projects'}`,
    `${c.dim('Agents can now follow harness workflows in your projects')}`
  ]);

  console.log('');
  for (const install of installs) {
    const written = install.results.filter((result) => result.status === 'written');
    const skipped = install.results.filter((result) => result.status === 'skipped');
    console.log(`  ${c.bold(install.label)} ${c.dim(`(${install.dest})`)}`);
    for (const result of install.results) {
      if (result.status === 'written') {
        console.log(`    ${c.green('✓')} ${result.skill}`);
        continue;
      }
      console.log(`    ${c.yellow('○')} ${result.skill} ${c.dim(`(${result.reason})`)}`);
    }
    if (written.length === 0 && skipped.length > 0) {
      console.log(`    ${c.dim('All skills already present')}`);
    }
    console.log('');
  }

  if (older > 0) {
    console.log(c.yellow(`  ${older} ${older === 1 ? 'skill is' : 'skills are'} older than this version. Run: npx harness-skills@latest update`));
    console.log('');
  }

  printSections(sections);
  console.log(c.bold('  Next — open a project and ask as you normally would:'));
  console.log('');
  for (const install of installs) {
    console.log(`  ${c.bold(install.label)}: ${c.dim(install.invokeHint)}`);
  }
  console.log('');
  console.log(`  ${c.cyan('"Set up this project so agents can work in it"')}`);
  console.log(`  ${c.dim('"This keeps failing the same way. Find out why"')}`);
  console.log('');
}
