import { defaults } from '../budget.mts';
import { random, type Slot } from '../design.mts';
import { evaluatorHash, fileHash } from '../manifest.mts';
import { confirmation } from './problems.mts';

export const arms = ['pi', 'retry4Plain', 'teohe3Plain'] as const;
export const limits = Object.freeze({ ...defaults, calls: 4, tokens: 4 * defaults.context });
const seed = 1729;
const locked = [
  'docs/adr/confirmation.md',
  'src/confirmation/problems.mts',
  'src/confirmation/grade.mts',
  'src/confirmation/protocol.mts',
  'src/confirmation/runner.mts',
  'src/confirmation/study.mts',
  'src/confirmation/compare.mts',
  'src/statistics.mts',
  'src/adaptive.mts',
  'src/strategies.mts',
  'src/teams/delegation.mts',
  'src/policy-edit.mts',
  'src/controller.mts',
  'src/bridge.mts',
  'src/trace.mts',
  'src/design.mts',
  'pi.mts',
  'live/runtime.py',
  'live/serve.py',
  'live/session.py',
  'live/checkpoint.py',
];

export function protocol() {
  const tasks = confirmation.map((t) => t.id);
  if (
    tasks.length !== 12 ||
    new Set(tasks).size !== tasks.length ||
    new Set(confirmation.map((t) => t.family)).size !== tasks.length ||
    confirmation.some((t) => t.split !== 'test' || !/^[a-z0-9-]+$/.test(t.id))
  )
    throw Error('Invalid confirmation families');
  const order: Slot[] = tasks.flatMap((task) => arms.map((arm) => ({ task, arm, rep: 1 })));
  const rand = random(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    schema: 'TEOHE-confirmation-1',
    phase: 'confirmation',
    evaluator: evaluatorHash(),
    limits,
    design: { arms, tasks, seed, repeats: 1 },
    order,
    locked: Object.fromEntries(locked.map((path) => [path, fileHash(path)])),
  };
}
