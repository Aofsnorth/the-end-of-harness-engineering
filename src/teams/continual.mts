import type { Strategy } from '../contracts.mts';
import {
  minimum,
  modes,
  search,
  trainRouter,
  type Mode,
  type Router,
  type Sample,
} from './router.mts';

interface Case<S extends string> {
  readonly id: string;
  readonly family: string;
  readonly split: S;
}

export interface Stage {
  readonly train: Case<'development'>;
  readonly validation: readonly Case<'validation'>[];
  readonly anchors: readonly Case<'anchor'>[];
  readonly probes: readonly Case<'probe'>[];
}

type Phase = 'first' | 'explore' | 'validation' | 'retention' | 'probe';
interface Result {
  readonly solved: boolean;
  readonly valid: boolean;
  readonly calls: number;
}
export type Evaluate = (id: string, mode: Mode, run: Strategy, phase: Phase) => Promise<Result>;
type Portfolio = Partial<Record<Mode, Strategy>> & { solo: Strategy };

function audit(stages: readonly Stage[]) {
  if (!stages.length) throw new Error('Empty development stream');
  const ids = new Set<string>();
  function register(group: readonly Case<string>[], expected: string) {
    if (!group.length) throw new Error(`Empty ${expected} set`);
    for (const { id, family, split } of group) {
      if (split !== expected || !id.trim() || !family.trim() || ids.has(id)) {
        throw new Error(`Overlapping or invalid ${expected} split`);
      }
      ids.add(id);
    }
  }
  for (const stage of stages) {
    register([stage.train], 'development');
    register(stage.validation, 'validation');
    register(stage.anchors, 'anchor');
    register(stage.probes, 'probe');
  }
}

/** HCL Eq. 11 on a lower triangular matrix of held-out probe rates (0..1). */
export function forgetting(rows: readonly (readonly number[])[]): number | null {
  if (
    rows.some(
      (row, i) => row.length !== i + 1 || row.some((r) => !Number.isFinite(r) || r < 0 || r > 1),
    )
  ) {
    throw new Error('Invalid probe matrix');
  }
  const last = rows.at(-1);
  if (!last || rows.length < 2) return null;
  return (
    last.slice(0, -1).reduce((sum, r, i) => {
      const best = Math.max(
        ...rows.slice(i).map((row) => {
          const value = row[i];
          if (value === undefined) throw new Error('Missing probe rate');
          return value;
        }),
      );
      return sum + (best - r);
    }, 0) /
    (rows.length - 1)
  );
}

// The evaluation port owns case lookup, isolation and external resource limits.
// It must create a fresh Context for *every* run, including validation pairs.
export async function runContinual(
  stages: readonly Stage[],
  strategies: Portfolio,
  evaluate: Evaluate,
  { limit = 24, maxLoss = 0 }: { limit?: number; maxLoss?: number } = {},
) {
  audit(stages);
  const enabled = modes.filter((mode) => strategies[mode] && minimum[mode] <= limit);
  if (
    !Number.isSafeInteger(limit) ||
    !Number.isSafeInteger(maxLoss) ||
    maxLoss < 0 ||
    !enabled.includes('solo') ||
    enabled.length < 2
  ) {
    throw new Error('Infeasible continual learning configuration');
  }
  let router = trainRouter([]);
  let calls = 0;
  const history = [];
  const anchors: Case<'anchor'>[] = [];
  const probes: (readonly Case<'probe'>[])[] = [];
  const matrix: number[][] = [];
  const costs: Record<Phase, number> = {
    first: 0,
    explore: 0,
    validation: 0,
    retention: 0,
    probe: 0,
  };
  const choose = (policy: Router, item: Case<string>) =>
    search(policy, item.family, limit, enabled).mode;

  async function measure(id: string, mode: Mode, phase: Phase) {
    const strategy = strategies[mode];
    if (!strategy) throw new Error(`Unavailable mode ${mode}`);
    const outcome = await evaluate(id, mode, strategy, phase);
    if (
      !Number.isSafeInteger(outcome.calls) ||
      outcome.calls < 0 ||
      outcome.calls > limit ||
      typeof outcome.solved !== 'boolean' ||
      typeof outcome.valid !== 'boolean' ||
      (outcome.solved && (!outcome.valid || outcome.calls === 0))
    ) {
      throw new Error('Invalid metered result');
    }
    calls += outcome.calls;
    costs[phase] += outcome.calls;
    return { mode, solved: outcome.solved, valid: outcome.valid, calls: outcome.calls };
  }

  for (const stage of stages) {
    const { train, validation } = stage;
    const first = await measure(train.id, choose(router, train), 'first');
    const outcomes = [first];
    for (const mode of enabled) {
      if (mode !== first.mode) outcomes.push(await measure(train.id, mode, 'explore'));
    }
    const experience: Sample[] = outcomes.map(({ mode, solved, calls }) => ({
      split: 'development',
      taskId: train.id,
      family: train.family,
      mode,
      solved,
      calls,
      limit,
    }));
    const candidate = trainRouter([...router.memory, ...experience]);
    let improvement = 0;
    let lost = 0;
    let valid = outcomes.every((entry) => entry.valid);
    let changed = false;
    for (const item of [...validation, ...anchors]) {
      const phase = item.split === 'validation' ? 'validation' : 'retention';
      const before = choose(router, item);
      const after = choose(candidate, item);
      const parent = await measure(item.id, before, phase);
      const next = await measure(item.id, after, phase);
      valid &&= parent.valid && next.valid;
      if (phase === 'validation') {
        changed ||= before !== after;
        improvement += Number(next.solved) - Number(parent.solved);
      } else if (parent.solved && !next.solved) lost++;
    }
    const accepted = valid && changed && improvement >= 1 && lost <= maxLoss;
    if (accepted) router = candidate;
    // Current anchors become available to the evaluator only at the next stage.
    anchors.push(...stage.anchors);
    probes.push(stage.probes);
    const row = [];
    for (const group of probes) {
      let passed = 0;
      for (const probe of group) {
        passed += Number((await measure(probe.id, choose(router, probe), 'probe')).solved);
      }
      row.push(passed / group.length);
    }
    matrix.push(row);
    history.push({
      taskId: train.id,
      first,
      experience,
      improvement,
      lost,
      valid,
      changed,
      accepted,
      probes: row,
    });
  }
  return { router, history, calls, costs, forgetting: forgetting(matrix) };
}
