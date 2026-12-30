import { count, record } from '../bridge.mts';
import { exactPaired } from '../confirmation/compare.mts';
import { pairedCI } from '../statistics.mts';
import { arms, type Arm } from './strategy.mts';
import type { FreshRow } from './trial.mts';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function group(arm: Arm, rows: FreshRow[]) {
  const results = rows.map((r) => r.result);
  const passed = results.filter((r) => r.pass).length;
  const errors = results.filter((r) => r.error !== null).length;
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const ms = sum(times);
  // The result already includes every turn. Trace usage is only for diagnostics.
  const tokens = errors
    ? null
    : sum(
        results.map((r) => {
          if (!count(r.input) || !count(r.output)) throw Error('Missing fresh usage');
          return r.input + r.output;
        }),
      );
  const peak = rows.flatMap((r) =>
    r.events.flatMap(({ kind, data }) =>
      kind === 'completion' && record(data) && record(data.usage) && count(data.usage.peakBytes)
        ? [data.usage.peakBytes]
        : [],
    ),
  );
  return {
    arm,
    n: rows.length,
    passed,
    errors,
    timeouts: results.filter((r) => r.error === 'timeout').length,
    calls: sum(results.map((r) => r.calls)),
    checks: sum(results.map((r) => r.checks)),
    publicOnly: results.filter((r) => r.dev && !r.pass).length,
    skipped: results.filter((r) => r.calls === 0).length,
    ms,
    tokens,
    medianMs: (times[5] + times[6]) / 2,
    p95Ms: times[11],
    peakBytes: peak.length ? Math.max(...peak) : null,
    msPerPass: passed ? ms / passed : null,
    tokensPerPass: passed && tokens !== null ? tokens / passed : null,
  };
}

function pair(task: string, rows: FreshRow[]) {
  if (rows.length !== arms.length || !arms.every((arm) => rows.some((r) => r.arm === arm)))
    throw Error('Missing or duplicate fresh pair');
  const v5 = rows.find((r) => r.arm === 'teohe5')?.result;
  if (!v5) throw Error('Missing v5');
  const pass = Object.fromEntries(rows.map((r) => [r.arm, r.result.pass])) as Record<Arm, boolean>;
  const first = rows
    .filter((r) => r.result.calls > 0)
    .map((r) => {
      const data = r.events.find((e) => e.kind === 'completion')?.data;
      return record(data) && record(data.usage) ? data.usage : null;
    });
  function consistent(key: 'text' | 'rendered') {
    const values = first.map((u) => u?.[key]);
    if (values.length < 2 || values.some((v) => typeof v !== 'string')) return null;
    return new Set(values).size === 1;
  }
  return {
    task,
    pass,
    local: v5.calls === 0 && v5.error === null,
    publicOnly: v5.dev && !v5.pass,
    samePrompt: consistent('rendered'),
    sameOutput: consistent('text'),
  };
}

type Group = ReturnType<typeof group>;
function contrast(candidate: Group, reference: Group, pairs: ReturnType<typeof pair>[]) {
  const deltas = pairs.map((p) => Number(p.pass[candidate.arm]) - Number(p.pass[reference.arm]));
  const wins = deltas.filter((v) => v > 0).length;
  const losses = deltas.filter((v) => v < 0).length;
  const lower = (a: number | null, b: number | null) => a !== null && b !== null && a < b;
  return {
    arm: reference.arm,
    wins,
    losses,
    ties: deltas.length - wins - losses,
    delta: sum(deltas) / deltas.length,
    ci: new Set(deltas).size > 1 ? pairedCI(deltas) : null,
    exact: exactPaired(wins, losses),
    dominates:
      losses === 0 &&
      candidate.errors === 0 &&
      reference.errors === 0 &&
      lower(candidate.msPerPass, reference.msPerPass) &&
      lower(candidate.tokensPerPass, reference.tokensPerPass),
  };
}

export function summarize(rows: FreshRow[]) {
  const tasks = [...new Set(rows.map((r) => r.task))].sort();
  if (tasks.length !== 12 || rows.length !== tasks.length * arms.length)
    throw Error('Incomplete fresh design');
  const pairs = tasks.map((task) =>
    pair(
      task,
      rows.filter((r) => r.task === task),
    ),
  );
  const groups = arms.map((arm) =>
    group(
      arm,
      rows.filter((r) => r.arm === arm),
    ),
  );
  const v5 = groups.find((g) => g.arm === 'teohe5');
  if (!v5) throw Error('Missing v5 group');
  const contrasts = groups.filter((g) => g !== v5).map((g) => contrast(v5, g, pairs));
  return { groups, contrasts, pairs };
}
