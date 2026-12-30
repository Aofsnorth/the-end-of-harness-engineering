import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { fileHash } from '../manifest.mts';
import { readTransfer } from '../transfer/study.mts';
import { readOneShot } from './one-shot.mts';
import { supplementalStudy } from './compare.mts';
import { planPath } from './plan.mts';
import { supplementReport } from './report.mts';

export async function analyzeSupplement() {
  const prefix = 'data/supplement/nanbeige';
  const study = await supplementalStudy(prefix);
  const expected = JSON.parse(readFileSync('data/supplement/index.json', 'utf8'));
  if (!isDeepStrictEqual({ plan: fileHash(planPath), checksums: study.checksums }, expected))
    throw Error('Unexpected Nanbeige archive');
  const pi = await readOneShot(prefix + '-pi.jsonl');
  const transfer = await readTransfer(prefix + '.jsonl');
  const ledger = [...pi.rows, ...transfer.rows].map(({ task, arm, result }) => [
    'nanbeige',
    task,
    1,
    arm,
    result.pass,
    result.ms,
    result.input === null || result.output === null ? 'NA' : result.input + result.output,
    result.error ?? '',
  ]);
  return { study, ledger, ...supplementReport(study) };
}
