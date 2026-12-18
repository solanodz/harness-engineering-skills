import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SKILL_ROOT } from './harness-utils.mjs';

// Only the short label and the group live here. What a skill does is read from the
// description in its SKILL.md, so the CLI cannot drift from the skill.
export const SKILL_CATALOG = {
  'harness-scaffold': { label: 'Scaffold', subsystem: 'Start here' },
  'harness-audit': { label: 'Audit', subsystem: 'Start here' },
  'harness-instructions': { label: 'Instructions', subsystem: 'Clarity' },
  'harness-repo-knowledge': { label: 'Repo map', subsystem: 'Clarity' },
  'harness-state': { label: 'State', subsystem: 'Continuity' },
  'harness-lifecycle': { label: 'Lifecycle', subsystem: 'Continuity' },
  'harness-scope': { label: 'Scope', subsystem: 'Focus' },
  'harness-verification': { label: 'Verification', subsystem: 'Proof' },
  'harness-e2e': { label: 'E2E', subsystem: 'Proof' },
  'harness-evaluator': { label: 'Evaluator', subsystem: 'Proof' },
  'harness-environment': { label: 'Environment', subsystem: 'Setup' },
  'harness-observability': { label: 'Observability', subsystem: 'Debug' },
  'harness-diagnose': { label: 'Diagnose', subsystem: 'Debug' }
};

// The first sentence of the description in skills/<name>/SKILL.md.
export function skillSummary(name) {
  try {
    const text = readFileSync(path.join(SKILL_ROOT, 'skills', name, 'SKILL.md'), 'utf8');
    const frontmatter = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
    const description = frontmatter.match(/^description:\s*([\s\S]*?)(?=\n[a-z-]+:|(?![\s\S]))/m)?.[1] ?? '';
    const value = description.replace(/^[>|]-?\s*/, '').replace(/\s+/g, ' ').trim();
    return value.match(/^.*?\.(?=\s|$)/)?.[0] ?? value;
  } catch {
    return '';
  }
}

export function getSkillMeta(name) {
  const meta = SKILL_CATALOG[name] || { label: name, subsystem: 'Skill' };
  return { ...meta, hint: skillSummary(name) };
}

export function formatSkillOption(name) {
  const meta = getSkillMeta(name);
  return { value: name, label: meta.label, hint: meta.hint, subsystem: meta.subsystem };
}
