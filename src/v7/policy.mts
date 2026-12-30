// Domain policy. The V6 repair ceiling is checked for drift in v7-policy.test.mts.
export const maxInitialChecks = 56;
export type Policy = Readonly<{ initialChecks: number }>;
export type Thresholds = Readonly<{ timeTolerance: number; tokenTolerance: number }>;
export type Observation = Readonly<{
  task: string;
  split: 'development' | 'validation';
  passed: boolean;
  error: string | null;
  calls: number;
  tokens: number | null;
  ms: number;
}>;

export function policy(value: unknown): Policy {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1 ||
    !Object.hasOwn(value, 'initialChecks') ||
    !('initialChecks' in value) ||
    typeof value.initialChecks !== 'number' ||
    !Number.isSafeInteger(value.initialChecks) ||
    value.initialChecks < 0 ||
    value.initialChecks > maxInitialChecks
  )
    throw Error('Invalid V7 policy');
  return Object.freeze({ initialChecks: value.initialChecks });
}

export type Outcome = Omit<Observation, 'task' | 'split'>;

export function validateOutcome(row: Outcome) {
  if (
    typeof row.passed !== 'boolean' ||
    !(row.error === null || typeof row.error === 'string') ||
    !Number.isSafeInteger(row.calls) ||
    row.calls < 0 ||
    !(row.tokens === null || (Number.isSafeInteger(row.tokens) && row.tokens >= 0)) ||
    !Number.isFinite(row.ms) ||
    row.ms < 0
  )
    throw Error('Invalid V7 outcome');
}

function validate(rows: readonly Observation[], split: Observation['split']) {
  const ids = new Set<string>();
  for (const row of rows) {
    if (
      row.split !== split ||
      typeof row.task !== 'string' ||
      !row.task.trim() ||
      ids.has(row.task)
    )
      throw Error('Invalid V7 ' + split + ' observation');
    validateOutcome(row);
    ids.add(row.task);
  }
}

function incomplete(row: Observation) {
  return row.error !== null || row.tokens === null;
}

// An inference on at least half of the development cases warrants testing one
// larger allowance for cheap local checks. The proposal still requires validation.
export function propose(
  parent: Policy,
  evidence: readonly Observation[],
  options: readonly number[],
): Policy {
  const base = policy(parent);
  validate(evidence, 'development');
  const alternatives = options
    .map((initialChecks) => policy({ initialChecks }))
    .sort((a, b) => a.initialChecks - b.initialChecks);
  const needModel = evidence.filter((row) => row.calls > 0).length;
  if (!evidence.length || evidence.some(incomplete) || 2 * needModel < evidence.length) return base;
  return alternatives.find((p) => p.initialChecks > base.initialChecks) ?? base;
}

function summarize(rows: readonly Observation[]) {
  const passed = rows.filter((row) => row.passed).length;
  const ms = rows.reduce((total, row) => total + row.ms, 0);
  const tokens = rows.some((row) => row.tokens === null)
    ? null
    : rows.reduce((total, row) => total + (row.tokens ?? 0), 0);
  if (!Number.isFinite(ms) || (tokens !== null && !Number.isSafeInteger(tokens)))
    throw Error('Invalid V7 totals');
  return Object.freeze({
    n: rows.length,
    errors: rows.filter((row) => row.error !== null).length,
    passed,
    ms,
    tokens,
    msPerPass: passed ? ms / passed : null,
    tokensPerPass: passed && tokens !== null ? tokens / passed : null,
  });
}

function movement(before: number, after: number, tolerance: number) {
  const delta = after - before;
  if (Math.abs(delta) <= before * tolerance) return 'tie';
  return delta < 0 ? 'improved' : 'worse';
}

function reasonFor(
  parent: Policy,
  candidate: Policy,
  before: ReturnType<typeof summarize>,
  after: ReturnType<typeof summarize>,
  lost: number,
  thresholds: Thresholds,
) {
  if (parent.initialChecks === candidate.initialChecks) return 'unchanged';
  if (before.errors || after.errors) return 'execution-error';
  if (lost > 0) return 'regression';
  if (
    before.msPerPass === null ||
    after.msPerPass === null ||
    before.tokensPerPass === null ||
    after.tokensPerPass === null
  )
    return 'insufficient-evidence';
  const time = movement(before.msPerPass, after.msPerPass, thresholds.timeTolerance);
  const tokens = movement(before.tokensPerPass, after.tokensPerPass, thresholds.tokenTolerance);
  if (time === 'worse' || tokens === 'worse') return 'cost-increase';
  if (after.passed > before.passed || tokens === 'improved' || time === 'improved')
    return 'improved';
  return 'tie';
}

// This is a conservative deployment rule, separate from exploratory screening.
// All attempted tasks contribute to the cost, including unsuccessful ones.
export function selectPolicy(
  parent: Policy,
  candidate: Policy,
  before: readonly Observation[],
  after: readonly Observation[],
  thresholds: Thresholds,
) {
  if (
    ![thresholds.timeTolerance, thresholds.tokenTolerance].every(
      (t) => Number.isFinite(t) && t >= 0 && t <= 1,
    )
  )
    throw Error('Invalid V7 tolerances');
  validate(before, 'validation');
  validate(after, 'validation');
  if (before.length !== after.length || before.some((row, i) => row.task !== after[i].task))
    throw Error('Unpaired V7 validation');
  const base = policy(parent);
  const child = policy(candidate);
  const a = summarize(before);
  const b = summarize(after);
  const lost = before.filter((row, i) => row.passed && !after[i].passed).length;
  const reason = reasonFor(base, child, a, b, lost, thresholds);
  const accepted = reason === 'improved';
  return Object.freeze({
    parent: base,
    candidate: child,
    before: a,
    after: b,
    lost,
    accepted,
    reason,
    selected: accepted ? child : base,
  });
}

export type Decision = ReturnType<typeof selectPolicy>;
