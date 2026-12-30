import { record } from '../bridge.mts';
import { exactPaired } from '../confirmation/compare.mts';
import type { Method } from './matrix.mts';
import type { Trial } from './study.mts';
import { transfer } from '../transfer/problems.mts';

function group(method: Method, rows: Trial[]) {
  const n = rows.length;
  const passed = rows.filter((r) => r.result.pass).length;
  const errors = rows.filter((r) => r.result.error !== null).length;
  const sum = (f: (t: Trial) => number) => rows.reduce((s, t) => s + f(t), 0);
  const ms = sum((r) => r.result.ms);
  const incomplete = rows.some((r) => r.result.error && !r.unreturned?.usage);
  const input = incomplete ? null : sum((r) => r.result.input ?? r.unreturned?.usage?.input ?? 0);
  const output = incomplete
    ? null
    : sum((r) => r.result.output ?? r.unreturned?.usage?.output ?? 0);
  const tokens = input === null || output === null ? null : input + output;
  const usage = rows.flatMap((r) =>
    r.unreturned?.usage
      ? [r.unreturned.usage]
      : r.events.flatMap((e) =>
          e.kind === 'completion' && record(e.data) && record(e.data.usage) ? [e.data.usage] : [],
        ),
  );
  const inferenceMs = incomplete ? null : usage.reduce((sum, c) => sum + Number(c.inferenceMs), 0);
  return {
    method,
    n,
    passed,
    errors,
    calls: sum((r) => r.result.calls),
    checks: sum((r) => r.result.checks),
    input,
    output,
    tokens,
    ms,
    inferenceMs,
    msPerPass: passed ? ms / passed : null,
    tokensPerPass: passed && tokens !== null ? tokens / passed : null,
    truncated: usage.filter((u) => u.finish === 'length').length,
  };
}

export function summarize(rows: Trial[], methods: Method[]) {
  if (
    rows.length !== methods.length * transfer.length ||
    new Set(methods).size !== methods.length ||
    !methods.includes('teohe4')
  )
    throw Error('Incomplete matrix');
  const groups = methods.map((m) =>
    group(
      m,
      rows.filter((r) => r.method === m),
    ),
  );
  const pairs = transfer.map(({ id }) => {
    const passed: Partial<Record<Method, boolean>> = {};
    for (const method of methods) {
      const trial = rows.find((r) => r.method === method && r.task === id);
      if (!trial) throw Error('Unpaired task');
      passed[method] = trial.result.pass;
    }
    return { task: id, passed };
  });
  const contrasts = methods
    .filter((m) => m !== 'teohe4')
    .map((method) => {
      const wins = pairs.filter((r) => r.passed.teohe4 && !r.passed[method]).length;
      const losses = pairs.filter((r) => !r.passed.teohe4 && r.passed[method]).length;
      return {
        method,
        wins,
        losses,
        ties: pairs.length - wins - losses,
        exactP: exactPaired(wins, losses),
      };
    });
  return { groups, pairs, contrasts };
}
