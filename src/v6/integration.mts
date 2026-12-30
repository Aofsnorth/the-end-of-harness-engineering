import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';
import { count, record } from '../bridge.mts';
import { fileHash } from '../manifest.mts';
import { integrateJS } from './phaser.mts';
import type { V6Row } from './trial.mts';
import { arms } from './strategy.mts';

export const diagnosticPath = 'data/v6/integration.json';
export function diagnosticFiles() {
  const files = [
    'docs/adr/v6-integration.md',
    'docs/adr/v6-phaser.md',
    'docs/adr/v6-python-integration.md',
    'src/v6/integration.mts',
    'src/v6/phaser.mts',
    'scripts/v6_python.py',
  ];
  return Object.fromEntries(files.map((p) => [p, fileHash(p)]));
}
export function integrationHash() {
  if (!isDeepStrictEqual(diagnosticFiles(), JSON.parse(readFileSync(diagnosticPath, 'utf8'))))
    throw Error('Integration checks changed');
  return fileHash(diagnosticPath);
}

type Outcome = { pass: boolean; tests: number; reason: string | null };
function validate(value: unknown): Outcome {
  if (
    !record(value) ||
    typeof value.pass !== 'boolean' ||
    !count(value.tests) ||
    !(value.reason === null || typeof value.reason === 'string') ||
    (value.pass && (value.tests < 1 || value.reason !== null))
  )
    throw Error('Invalid function diagnostic');
  return { pass: value.pass, tests: value.tests, reason: value.reason };
}
function python(rows: V6Row[]) {
  if (!rows.length) return [];
  const input =
    rows.map((row) => JSON.stringify({ task: row.task, answer: row.result.answer })).join('\n') +
    '\n';
  const text = execFileSync('python', ['-I', '-B', 'scripts/v6_python.py'], {
    input,
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true,
  });
  const lines = text.trimEnd().split(/\r?\n/);
  if (lines.length !== rows.length) throw Error('Incomplete Python validation');
  return lines.map((line) => validate(JSON.parse(line)));
}

// Offline diagnostic only. No re-ranking, no new model calls, no second chance.
export function integrate(rows: V6Row[]) {
  const pending = python(rows.filter((r) => r.task.startsWith('py-') && !r.result.error));
  const results = rows.map(({ task, arm, result }) => {
    const outcome = result.error
      ? { pass: false, tests: 0, reason: result.error }
      : validate(task.startsWith('py-') ? pending.shift() : integrateJS(task, result.answer));
    return { task, arm, primary: result.pass, ...outcome };
  });
  if (pending.length) throw Error('Unused Python diagnostic');
  const groups = arms.map((arm) => {
    const items = results.filter((r) => r.arm === arm);
    return {
      arm,
      js: items.filter((r) => r.task.startsWith('js-') && r.pass).length,
      py: items.filter((r) => r.task.startsWith('py-') && r.pass).length,
      both: items.filter((r) => r.primary && r.pass).length,
      dropped: items.filter((r) => r.primary && !r.pass).map((r) => r.task),
      diagnosticOnly: items.filter((r) => !r.primary && r.pass).map((r) => r.task),
    };
  });
  return { groups, results };
}
