import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { random } from '../design.mts';
import { fileHash } from '../manifest.mts';
import { verifyPlan, planPath as basePath } from '../supplement/plan.mts';
import { frozen as transferDesign } from '../transfer/protocol.mts';
import { checkLimit, repairLimit } from '../transfer/strategies.mts';
import { fresh } from './problems.mts';
import { arms } from './strategy.mts';

export const path = 'data/fresh-plan.json';
const files = [
  'docs/adr/fresh.md',
  'live/fresh.py',
  'live/requirements-win.txt',
  'src/manifest.mts',
  'src/policy-edit.mts',
  'src/fresh/problems.mts',
  'src/fresh/grade.mts',
  'src/fresh/strategy.mts',
  'src/fresh/trial.mts',
  'src/fresh/protocol.mts',
  'src/fresh/study.mts',
  'src/fresh/stats.mts',
  'scripts/audit_fresh.py',
];

export function design() {
  const base = verifyPlan();
  const previous = transferDesign();
  const tasks = fresh.map((t) => t.id);
  if (
    tasks.length !== 12 ||
    new Set(tasks).size !== 12 ||
    new Set(fresh.map((t) => t.family)).size !== 12 ||
    fresh.some(
      (t) =>
        t.split !== 'test' ||
        previous.tasks.includes(t.id) ||
        !/^[a-z0-9-]+$/.test(t.id) ||
        t.examples.length !== 3,
    )
  )
    throw Error('Bad fresh task set');
  const seed = 20261230;
  const rng = random(seed);
  const order = tasks.flatMap((task) => arms.map((arm) => ({ task, arm })));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    seed,
    order,
    tasks,
    arms,
    limits: base.limits,
    checkLimit,
    repairLimit,
    evaluator: base.evaluator,
    base: fileHash(basePath),
    profiles: { lfm3: previous.profiles.lfm3, nanbeige: base.profile },
    locked: Object.fromEntries(files.map((file) => [file, fileHash(file)])),
  };
}
export function frozen() {
  const expected = design();
  if (!isDeepStrictEqual(expected, JSON.parse(readFileSync(path, 'utf8'))))
    throw Error('Fresh plan changed');
  return expected;
}
