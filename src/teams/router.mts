import type { Strategy } from '../contracts.mts';
import { council } from './council.mts';
import { independent, planning, solo, targeted } from './delegation.mts';

const strategies = { solo, planning, independent, targeted, council } as const;
export type Mode = keyof typeof strategies;
export const modes = Object.freeze(Object.keys(strategies) as Mode[]);
// Minimum calls to complete a clean trajectory. Actual reservations remain in Context.
export const minimum: Readonly<Record<Mode, number>> = Object.freeze({
  solo: 1,
  planning: 3,
  independent: 2,
  targeted: 2,
  council: 12,
});

export interface Sample {
  readonly split: 'development';
  readonly taskId: string;
  readonly family: string;
  readonly mode: Mode;
  readonly solved: boolean;
  readonly calls: number;
  readonly limit: number;
}

export function trainRouter(samples: readonly Sample[]) {
  const memory = samples.map(({ split, taskId, family, mode, solved, calls, limit }) => {
    if (
      split !== 'development' ||
      typeof taskId !== 'string' ||
      !taskId.trim() ||
      typeof family !== 'string' ||
      !family.trim() ||
      !modes.includes(mode) ||
      typeof solved !== 'boolean' ||
      !Number.isSafeInteger(calls) ||
      calls < 0 ||
      (solved && !calls) ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      calls > limit
    ) {
      throw new Error('Expected a metered development execution');
    }
    return Object.freeze({ split, taskId, family, mode, solved, calls, limit });
  });
  // A Laplace-smoothed Bernoulli estimate prevents a single win from dominating.
  const capabilities = [...new Set(['', ...memory.map((s) => s.family)])].flatMap((family) =>
    modes.flatMap((mode) => {
      const rows = memory.filter((s) => (!family || s.family === family) && s.mode === mode);
      if (!rows.length) return [];
      const ability = (1 + rows.filter((r) => r.solved).length) / (rows.length + 2);
      const cost = rows.reduce((sum, r) => sum + r.calls / r.limit, 0) / rows.length;
      return [
        Object.freeze({
          family,
          mode,
          count: rows.length,
          ability,
          cost,
          utility: ability - 0.2 * cost,
        }),
      ];
    }),
  );
  return Object.freeze({
    memory: Object.freeze(memory),
    capabilities: Object.freeze(capabilities),
  });
}

export type Router = ReturnType<typeof trainRouter>;

interface Branch {
  prior: number;
  visits: number;
  total: number;
  value: number;
  mode?: Mode;
  children: Branch[];
}

function node(prior: number, value: number, children: Branch[]): Branch {
  return { prior, value, visits: 0, total: 0, children };
}

function best(branches: Branch[], score: (b: Branch) => number) {
  return branches.reduce((a, b) => (score(b) > score(a) ? b : a));
}

// One tree level decides whether to delegate, the next chooses the workflow.
// Priors come from measured success, leaf values also penalize call consumption.
function simulate(parent: Branch): number {
  if (!parent.children.length) return parent.value;
  const mass = parent.children.reduce((sum, b) => sum + b.prior, 0);
  const child = best(parent.children, (b) => {
    const mean = b.total / Math.max(1, b.visits);
    return mean + (2.5 * (b.prior / mass) * Math.sqrt(Math.max(1, parent.visits))) / (1 + b.visits);
  });
  const reward = simulate(child);
  child.visits++;
  child.total += reward;
  return reward;
}

export function search(
  router: Router,
  family: string,
  calls: number,
  enabled: readonly Mode[] = modes,
) {
  if (!Number.isSafeInteger(calls) || calls < 1) throw new Error('No feasible workflow');
  const feasible = router.capabilities.filter(
    (row) => enabled.includes(row.mode) && minimum[row.mode] <= calls,
  );
  const local = feasible.filter((row) => row.family === family);
  const rows = local.length ? local : feasible.filter((row) => row.family === '');
  const leaves = rows.map((row) => ({ ...node(row.ability, row.utility, []), mode: row.mode }));
  const actions: Branch[] = leaves.filter((b) => b.mode === 'solo');
  const delegated = leaves.filter((b) => b.mode !== 'solo');
  if (delegated.length)
    actions.push(node(Math.max(...delegated.map((b) => b.prior)), 0, delegated));
  if (!actions.length) {
    if (!enabled.includes('solo')) throw new Error('No feasible workflow');
    return { mode: 'solo' as const, visits: [], source: 'cold-start', simulations: 0 };
  }
  const root = node(1, 0, actions);
  const simulations = 64;
  for (let i = 0; i < simulations; i++) {
    simulate(root);
    root.visits++;
  }
  let chosen = root;
  while (chosen.children.length) chosen = best(chosen.children, (b) => b.visits);
  if (!chosen.mode) throw new Error('No selected workflow');
  return {
    mode: chosen.mode,
    visits: leaves.map((b) => ({ mode: b.mode, visits: b.visits, value: b.value })),
    source: local.length ? 'family' : 'pooled',
    simulations,
  };
}

export function learned(input: Router): Strategy {
  // Rebuild a frozen snapshot from evidence, ignoring any supplied derived scores.
  const router = trainRouter(input.memory);
  return async (ctx) => {
    if (router.memory.some((s) => s.taskId === ctx.task.id))
      throw new Error('Training task reused');
    const decision = search(router, ctx.task.family, ctx.remaining().calls);
    ctx.record('team.search', decision);
    return strategies[decision.mode](ctx);
  };
}

export const rule: Strategy = async (ctx) => {
  const mode = ctx.remaining().calls >= 3 ? 'targeted' : 'solo';
  ctx.record('team.rule', { mode });
  return strategies[mode](ctx);
};
