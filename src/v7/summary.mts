import type { Row, Variant } from './trial.mts';
import type { Observation } from './policy.mts';

function tokens(row: Row) {
  const { input, output, error } = row.result;
  return error || input === null || output === null ? null : input + output;
}
export function observations(
  rows: Row[],
  phase: Observation['split'],
  arm: 'parent' | 'candidate',
): Observation[] {
  return rows
    .filter((row) => row.phase === phase && row.arm === arm)
    .map((row) => ({
      task: row.task,
      split: phase,
      passed: row.result.pass,
      error: row.result.error,
      calls: row.result.calls,
      tokens: tokens(row),
      ms: row.result.ms,
    }))
    .sort((a, b) => (a.task < b.task ? -1 : a.task > b.task ? 1 : 0));
}
function usage(rows: Row[]) {
  const sum = (fn: (r: Row) => number) => rows.reduce((n, r) => n + fn(r), 0);
  return {
    n: rows.length,
    passed: sum((r) => Number(r.result.pass)),
    calls: sum((r) => r.result.calls),
    errors: sum((r) => Number(r.result.error !== null)),
    tokens: rows.some((r) => tokens(r) === null) ? null : sum((r) => tokens(r) ?? 0),
    ms: sum((r) => r.result.ms),
  };
}
export function totals(
  arms: readonly Variant[],
  rows: Row[],
  baseSetupMs: number,
  selectionMs: number,
) {
  const fit = usage(rows.filter((r) => r.phase !== 'evaluation'));
  return arms.map((arm) => {
    const base = ['local6', 'teohe6', 'v7Core', 'v7Hybrid', 'teohe7'].includes(arm)
      ? baseSetupMs
      : 0;
    return {
      arm,
      ...usage(rows.filter((r) => r.phase === 'evaluation' && r.arm === arm)),
      setupMs: base + (arm === 'teohe7' ? fit.ms + selectionMs : 0),
      setupTokens: arm === 'teohe7' ? fit.tokens : 0,
    };
  });
}
