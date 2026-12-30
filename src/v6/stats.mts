import { count, record } from '../bridge.mts';
import { exactPaired } from '../confirmation/compare.mts';
import { breakEven, pairedCI } from '../statistics.mts';
import { arms, type Arm } from './strategy.mts';
import type { V6Row } from './trial.mts';

type Result = V6Row['result'];
function tokensFor(r: Result) {
  if (r.error !== null) return null;
  if (!count(r.input) || !count(r.output)) throw Error('Missing V6 token usage');
  return r.input + r.output;
}

function group(arm: Arm, outcomes: Result[], setupMs: number) {
  const sum = (f: (r: Result) => number) => outcomes.reduce((n, r) => n + f(r), 0);
  const passed = sum((r) => Number(r.pass));
  const errors = sum((r) => Number(r.error !== null));
  const ms = sum((r) => r.ms);
  // A failed request may have been billed. Unknown usage must never be counted as zero.
  const tokens = errors ? null : sum((r) => tokensFor(r) ?? 0);
  const investment = arm === 'teohe6' || arm === 'local6' ? setupMs : 0;
  return {
    arm,
    n: outcomes.length,
    passed,
    errors,
    calls: sum((r) => r.calls),
    checks: sum((r) => r.checks),
    cached: sum((r) => r.cached),
    guardRejected: sum((r) => r.guardRejected),
    publicOnly: sum((r) => Number(r.dev && !r.pass)),
    skipped: sum((r) => Number(r.calls === 0)),
    ms,
    tokens,
    msPerPass: passed ? ms / passed : null,
    tokensPerPass: passed && tokens !== null ? tokens / passed : null,
    chargedMsPerPass: passed ? (ms + investment) / passed : null,
    short: sum((r) => Number(r.pass && r.ms <= 10000 && (tokensFor(r) ?? Infinity) <= 512)),
  };
}

function pair(task: string, rows: V6Row[]) {
  if (rows.length !== arms.length || !arms.every((arm) => rows.some((r) => r.arm === arm)))
    throw Error('Missing or duplicate V6 pair');
  const pass = Object.fromEntries(rows.map((r) => [r.arm, r.result.pass])) as Record<Arm, boolean>;
  const firsts = rows
    .filter((r) => r.result.calls > 0)
    .map((r) => {
      const data = r.events.find((event) => event.kind === 'completion')?.data;
      return record(data) && record(data.usage) ? data.usage : null;
    });
  function same(key: 'rendered' | 'text') {
    const values = firsts.map((usage) => usage?.[key]);
    if (values.length < 2 || values.some((v) => typeof v !== 'string')) return null;
    return new Set(values).size === 1;
  }
  return { task, pass, samePrompt: same('rendered'), sameOutput: same('text') };
}

type Group = ReturnType<typeof group>;
function contrast(v6: Group, ref: Group, pairs: ReturnType<typeof pair>[], setupMs: number) {
  const changes = pairs.map((p) => Number(p.pass.teohe6) - Number(p.pass[ref.arm]));
  const wins = changes.filter((v) => v === 1).length;
  const losses = changes.filter((v) => v === -1).length;
  const eligible = !losses && !v6.errors && !ref.errors && v6.passed > 0 && ref.passed > 0;
  const lower = (a: number | null, b: number | null) => a !== null && b !== null && a < b;
  // Raw paired task savings, not savings per success. Both V6 variants pay the same setup.
  const incremental = ref.arm === 'local6' ? 0 : setupMs;
  const recovery = eligible ? breakEven(incremental * pairs.length, ref.ms - v6.ms) : null;
  return {
    arm: ref.arm,
    wins,
    ties: pairs.length - wins - losses,
    losses,
    delta: (wins - losses) / pairs.length,
    ci: new Set(changes).size > 1 ? pairedCI(changes) : null,
    exact: exactPaired(wins, losses),
    dominates:
      eligible &&
      lower(v6.chargedMsPerPass, ref.chargedMsPerPass) &&
      lower(v6.tokensPerPass, ref.tokensPerPass),
    breakEvenTasks: recovery?.recover ?? null,
  };
}

export function summarize(rows: V6Row[], setupMs: number) {
  if (!count(setupMs)) throw Error('Invalid V6 setup cost');
  const tasks = [...new Set(rows.map((r) => r.task))].sort();
  if (!tasks.length || tasks.length > 12 || rows.length !== tasks.length * arms.length)
    throw Error('Incomplete or unsupported V6 matrix');
  const pairs = tasks.map((task) =>
    pair(
      task,
      rows.filter((r) => r.task === task),
    ),
  );
  const groups = arms.map((arm) =>
    group(
      arm,
      rows.filter((r) => r.arm === arm).map((r) => r.result),
      setupMs,
    ),
  );
  const v6 = groups.find((g) => g.arm === 'teohe6');
  if (!v6) throw Error('Missing V6 arm');
  const contrasts = groups.filter((g) => g !== v6).map((g) => contrast(v6, g, pairs, setupMs));
  return { groups, contrasts, pairs };
}
