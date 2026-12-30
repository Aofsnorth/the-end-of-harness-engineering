import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { fileHash } from '../manifest.mts';
import { oneShotPlan } from './one-shot.mts';

export const planPath = 'data/nanbeige-plan.json';
const sources = [
  'live/nanbeige.py',
  'live/nanbeige_runtime.py',
  'live/nanbeige_checkpoint.py',
  'live/requirements-nanbeige-win.txt',
  'src/supplement/compare.mts',
  'src/supplement/one-shot.mts',
  'src/supplement/plan.mts',
];

export function additionalPlan() {
  return {
    ...oneShotPlan('nanbeige'),
    protocol: fileHash('docs/adr/nanbeige.md'),
    blocks: ['pi', 'transfer'],
    locked: Object.fromEntries(sources.map((path) => [path, fileHash(path)])),
  };
}

export function verifyPlan() {
  const plan = additionalPlan();
  if (!isDeepStrictEqual(plan, JSON.parse(readFileSync(planPath, 'utf8'))))
    throw Error('Different Nanbeige design');
  return plan;
}
