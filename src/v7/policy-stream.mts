import { forgetting } from '../teams/continual.mts';
import {
  policy,
  propose,
  selectPolicy,
  validateOutcome,
  type Observation,
  type Outcome,
  type Policy,
  type Thresholds,
} from './policy.mts';

type Split = 'development' | 'validation' | 'anchor' | 'probe';
type Item<S extends Split = Split> = Readonly<{ task: string; family: string; split: S }>;
export type Stage = Readonly<{
  development: Item<'development'>;
  validation: readonly Item<'validation'>[];
  anchors: readonly Item<'anchor'>[];
  probes: readonly Item<'probe'>[];
}>;
type Plan = Readonly<{
  profile: string;
  mode: 'fresh' | 'continual';
  parent: Policy;
  options: readonly number[];
  thresholds: Thresholds;
  stages: readonly Stage[];
}>;

// A trusted evaluator supplies observations from isolated trials of one profile.
// Never substitute an observation from a different policy when a pair is missing.
export type Measure = (item: Item, selected: Policy, profile: string) => Outcome | Promise<Outcome>;

function check(plan: Plan) {
  if (
    !/^[a-f0-9]{64}$/.test(plan.profile) ||
    !['fresh', 'continual'].includes(plan.mode) ||
    !plan.stages.length
  )
    throw Error('Invalid V7 stream');
  const tasks = new Set<string>();
  const splits = new Map<string, Split>();
  function register(items: readonly Item[], split: Split) {
    if (!items.length) throw Error('Missing V7 ' + split);
    for (const item of items) {
      const prior = splits.get(item.family);
      if (
        item.split !== split ||
        !item.task.trim() ||
        !item.family.trim() ||
        tasks.has(item.task) ||
        (prior !== undefined && prior !== split)
      )
        throw Error('V7 overlap or wrong split');
      tasks.add(item.task);
      splits.set(item.family, split);
    }
  }
  for (const stage of plan.stages) {
    register([stage.development], 'development');
    register(stage.validation, 'validation');
    register(stage.anchors, 'anchor');
    register(stage.probes, 'probe');
  }
}

// The proposal never sees probes. Previous anchors can veto but cannot rescue a
// candidate rejected on the current validation set.
export async function runPolicyStream(input: Plan, measure: Measure) {
  const plan = structuredClone(input);
  check(plan);
  let selected = policy(plan.parent);
  const journal = [];
  const history: Item<'anchor'>[] = [];
  const groups: Stage['probes'][] = [];
  const matrix: number[][] = [];
  let probeError = false;
  for (const stage of plan.stages) {
    const parent = selected;
    const trials: (Outcome & { item: Item; policy: Policy })[] = [];
    async function observe(item: Item, p: Policy) {
      const { passed, error, calls, tokens, ms } = await measure(
        Object.freeze(item),
        p,
        plan.profile,
      );
      const outcome = { passed, error, calls, tokens, ms };
      validateOutcome(outcome);
      trials.push({ item, policy: p, ...outcome });
      return outcome;
    }
    const first = {
      task: stage.development.task,
      split: 'development' as const,
      ...(await observe(stage.development, parent)),
    };
    const candidate = plan.mode === 'continual' ? propose(parent, [first], plan.options) : parent;
    const before: Observation[] = [],
      after: Observation[] = [];
    async function compare(items: readonly Item<'validation' | 'anchor'>[]) {
      for (const item of items) {
        before.push({ task: item.task, split: 'validation', ...(await observe(item, parent)) });
        after.push({ task: item.task, split: 'validation', ...(await observe(item, candidate)) });
      }
      return selectPolicy(parent, candidate, before, after, plan.thresholds);
    }
    let decision = null;
    if (candidate.initialChecks !== parent.initialChecks) {
      decision = await compare(stage.validation);
      if (decision.accepted && history.length) decision = await compare(history);
      selected = decision.selected;
    }
    history.push(...stage.anchors);
    groups.push(stage.probes);
    const rates = [];
    for (const group of groups) {
      let successes = 0;
      for (const probe of group) {
        const row = await observe(probe, selected);
        probeError ||= row.error !== null;
        successes += Number(row.passed);
      }
      rates.push(successes / group.length);
    }
    matrix.push(rates);
    journal.push({ parent, first, candidate, decision, selected, trials });
  }
  return {
    profile: plan.profile,
    mode: plan.mode,
    selected,
    journal,
    forgetting: probeError ? null : forgetting(matrix),
  };
}
