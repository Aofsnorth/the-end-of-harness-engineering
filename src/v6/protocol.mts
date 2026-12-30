import { globSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { random } from '../design.mts';
import { fileHash } from '../manifest.mts';
import { frozen as previous, path as base } from '../fresh/protocol.mts';
import { profileFor } from '../transfer/protocol.mts';
import { cases } from './grade.mts';
import { arms } from './strategy.mts';

export const path = 'data/v6/plan.json';
const locks = [
  'docs/adr/v6.md',
  'docs/adr/v6-js.md',
  'docs/adr/v6-py.md',
  'live/v6.py',
  'scripts/audit_v6.py',
  'scripts/audit_transfer.py',
  'src/v6/cases.mts',
  'src/v6/js.mts',
  'src/v6/py.mts',
  'src/v6/grade.mts',
  'src/v6/edits.mts',
  'src/v6/evolve.mts',
  'src/v6/setup.mts',
  'src/v6/strategy.mts',
  'src/v6/protocol.mts',
  'src/v6/meter.mts',
  'src/v6/trial.mts',
  'src/v6/study.mts',
  'src/v6/stats.mts',
];

export function design() {
  const earlier = previous();
  const tasks = cases.map((c) => c.task.id);
  if (
    tasks.length !== 8 ||
    new Set(tasks).size !== 8 ||
    new Set(cases.map((c) => c.task.family)).size !== 8 ||
    cases.some((c) => c.task.split !== 'test' || !c.source.startsWith('data/v6/'))
  )
    throw Error('Bad V6 tasks');
  const files = globSync(['data/v6/js/*', 'data/v6/py/*'])
    .map((f) => f.replaceAll('\\', '/'))
    .sort();
  if (!cases.every((c) => files.includes(c.source))) throw Error('Missing upstream source');
  const seed = 61729;
  const rng = random(seed);
  const order = tasks.flatMap((task) => arms.map((arm) => ({ arm, task })));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    seed,
    order,
    tasks,
    arms,
    profiles: earlier.profiles,
    base: fileHash(base),
    evaluator: earlier.evaluator,
    limits: earlier.limits,
    checkLimit: earlier.checkLimit,
    locked: Object.fromEntries([...locks, ...files].map((file) => [file, fileHash(file)])),
  };
}
export function frozen() {
  const result = design();
  if (!isDeepStrictEqual(result, JSON.parse(readFileSync(path, 'utf8'))))
    throw Error('Changed V6 plan');
  return result;
}

// Non-reference profiles can only be reported separately. Never overwrite the original schedule.
export function identity(key: unknown, plan: ReturnType<typeof design>) {
  if (typeof key !== 'string' || !/^[a-z0-9-]{1,60}$/.test(key)) throw Error('Invalid model key');
  if (key === 'lfm3' || key === 'nanbeige')
    return { key, profile: plan.profiles[key], phase: 'exploratory' };
  return { key, profile: profileFor(key), phase: 'extension' };
}
