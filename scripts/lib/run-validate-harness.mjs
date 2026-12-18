import path from 'node:path';
import { writeText } from './harness-utils.mjs';
import { assessHarness, assessmentHtml, formatAssessment } from './assess-harness.mjs';

export async function runValidateHarness(options = {}) {
  const target = path.resolve(options.target || process.cwd());
  const minScore = Number(options.minScore ?? 70);
  const result = await assessHarness(target, { run: Boolean(options.run) });
  let htmlPath;

  if (options.html) {
    htmlPath = path.resolve(options.html);
    await writeText(htmlPath, assessmentHtml(result, `Harness validation: ${path.basename(target)}`));
  }

  return { target, result, minScore, htmlPath };
}

export function printValidateHarnessResult({ target, result, minScore, htmlPath }, { json = false } = {}) {
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    if (htmlPath) console.log(`HTML report written to ${htmlPath}`);
    console.log(formatAssessment(result, target));
  }

  if (result.nothingToValidate || result.overall < minScore) {
    process.exitCode = 1;
  }
}
