import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { random } from '../design.mts';
import { fileHash, evaluatorHash } from '../manifest.mts';
import type { Profile } from '../portable/adapter.mts';
import { transfer } from './problems.mts';
import { strategies, checkLimit, type Arm } from './strategies.mts';
import { limits, type Slot } from './trial.mts';

const paths = [
  'docs/adr/transfer.md',
  'src/transfer/protocol.mts',
  'src/transfer/study.mts',
  'src/transfer/expression.mts',
  'src/transfer/strategies.mts',
  'src/transfer/trial.mts',
  'src/transfer/problems.mts',
  'src/transfer/grade.mts',
  'src/transfer/stats.mts',
  'src/portable/adapter.mts',
  'src/adaptive.mts',
  'src/trace.mts',
  'src/bridge.mts',
  'src/design.mts',
  'src/statistics.mts',
  'pi.mts',
  'live/portable_runtime.py',
  'src/confirmation/compare.mts',
  'live/portable_serve.py',
  'live/transfer.py',
  'live/runtime.py',
  'live/checkpoint.py',
];
export const arms = Object.keys(strategies) as Arm[];
export const primary = ['lfm3', 'qwen-coder'];
export function profileFor(key: string): Profile {
  if (!/^[a-z0-9-]{1,60}$/.test(key)) throw Error('Invalid profile name');
  return JSON.parse(readFileSync('data/profiles/' + key + '.json', 'utf8'));
}
export function plan() {
  const seed = 1729;
  const rand = random(seed);
  const tasks = transfer.map((t) => t.id);
  if (
    tasks.length !== 12 ||
    new Set(tasks).size !== 12 ||
    new Set(transfer.map((t) => t.family)).size !== 12 ||
    transfer.some((t) => t.split !== 'test' || !/^[a-z0-9-]+$/.test(t.id))
  )
    throw Error('Invalid task set');
  const order: Slot[] = tasks.flatMap((task) => arms.map((arm) => ({ arm, task })));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    seed,
    limits,
    checkLimit,
    arms,
    tasks,
    order,
    evaluator: evaluatorHash(),
    profiles: Object.fromEntries(primary.map((k) => [k, profileFor(k)])),
    locked: Object.fromEntries(paths.map((p) => [p, fileHash(p)])),
  };
}
export const planFile = 'data/transfer-plan.json';
export function frozen() {
  const design = plan();
  if (!isDeepStrictEqual(JSON.parse(readFileSync(planFile, 'utf8')), design))
    throw Error('Changed transfer design');
  return design;
}
