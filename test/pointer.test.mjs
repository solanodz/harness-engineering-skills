import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(path.join(ROOT, p), 'utf8');
const squash = (s) => s.replace(/^[ ]+/gm, '').trim();

test('the skills pointer is the same in the template and in the skills that write instruction files', async () => {
  const pointer = squash(await read('templates/skills-pointer.md'));
  assert.match(pointer, /load each skill whose description could apply/);
  for (const skill of ['harness-scaffold', 'harness-instructions']) {
    const body = squash(await read(`skills/${skill}/SKILL.md`));
    assert.ok(body.includes(pointer), `${skill} does not carry the pointer word for word`);
  }
});
