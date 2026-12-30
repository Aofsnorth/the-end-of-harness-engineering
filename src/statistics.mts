import { random } from './design.mts';
import { isMeasurement, record } from './bridge.mts';
import type { Row } from './study.mts';

export function breakEven(investment: number, saving: number) {
  if (!Number.isFinite(investment) || !Number.isFinite(saving) || investment < 0)
    throw Error('Invalid accounting');
  if (saving <= 0) return null;
  return {
    recover: Math.ceil(investment / saving),
    netPositive: Math.floor(investment / saving) + 1,
  };
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => sum(xs) / xs.length;
function median(xs: number[]) {
  const sorted = [...xs].sort((a, b) => a - b);
  return (sorted[Math.floor((xs.length - 1) / 2)] + sorted[Math.floor(xs.length / 2)]) / 2;
}
function quantile(xs: number[], p: number) {
  return [...xs].sort((a, b) => a - b)[Math.max(0, Math.ceil(xs.length * p) - 1)];
}
export function pairedCI(taskDifferences: number[], seed = 1729) {
  // An exploratory minimum fixed before running the task bootstrap. No small-pilot significance claim.
  if (taskDifferences.length < 10) return null;
  const rand = random(seed);
  const draws = Array.from({ length: 10000 }, () =>
    mean(taskDifferences.map(() => taskDifferences[Math.floor(rand() * taskDifferences.length)])),
  );
  return [quantile(draws, 0.025), quantile(draws, 0.975)];
}

export function measurements(rows: Row[]) {
  return rows.flatMap((row) =>
    row.events.flatMap((e) =>
      e.kind === 'completion' && record(e.data) && isMeasurement(e.data.usage)
        ? [e.data.usage]
        : [],
    ),
  );
}
function group(rows: Row[]) {
  const times = rows.map((row) => row.result.ms);
  const passed = rows.filter((row) => row.result.pass).length;
  const calls = measurements(rows);
  const complete = !rows.some((r) => r.result.tokens === null);
  const tokens = complete ? sum(rows.map((r) => r.result.tokens ?? 0)) : null;
  const decodes = calls.filter((c) => c.output > 1 && c.decodeMs !== null && c.decodeMs > 0);
  const ttf = calls.flatMap((c) => (c.ttftMs === null ? [] : [c.ttftMs]));
  const overhead = rows.flatMap((r) =>
    r.events.flatMap((e) =>
      e.kind === 'policy.evolution.decision' && record(e.data) ? [e.data] : [],
    ),
  );
  const perTask = [...new Set(rows.map((r) => r.task))].sort().map((task) => {
    const subset = rows.filter((x) => x.task === task);
    return {
      task,
      rate: mean(subset.map((r) => Number(r.result.pass))),
      ms: mean(subset.map((r) => r.result.ms)),
    };
  });
  return {
    attempts: rows.length,
    passed,
    meanSuccess: mean(perTask.map((t) => t.rate)),
    perTask,
    totalMs: sum(times),
    medianMs: median(times),
    p95Ms: quantile(times, 0.95),
    msPerPass: passed ? sum(times) / passed : null,
    errors: rows.filter((r) => r.result.error !== null).length,
    timeouts: rows.filter((r) => r.result.error === 'timeout').length,
    requests: rows.flatMap((r) => r.events.filter((e) => e.kind === 'dispatch')).length,
    completions: calls.length,
    tokens,
    tokensPerPass: passed && tokens !== null ? tokens / passed : null,
    input: complete ? sum(calls.map((c) => c.input)) : null,
    output: complete ? sum(calls.map((c) => c.output)) : null,
    schemaDelta: complete ? sum(calls.map((c) => c.toolDelta)) : null,
    systemStandalone: complete ? sum(calls.map((c) => c.systemStandalone)) : null,
    cacheRead: complete ? sum(calls.map((c) => c.cacheRead)) : null,
    ttftMedianMs: ttf.length ? median(ttf) : null,
    streamTokensPerSecond: decodes.length
      ? (sum(decodes.map((c) => c.output - 1)) * 1000) / sum(decodes.map((c) => c.decodeMs ?? 0))
      : null,
    wallTokensPerSecond:
      complete && sum(times) > 0 ? (sum(calls.map((c) => c.output)) * 1000) / sum(times) : null,
    peakTorchBytes: calls.length ? Math.max(...calls.map((c) => c.peakBytes)) : null,
    verifyMs: sum(rows.map((r) => r.result.verifyMs)),
    usd: null,
    joules: null,
    decisions: overhead.length,
    accepted: overhead.filter((e) => e.action === 'accept').length,
    invalid: overhead.filter((e) => e.reason === 'invalid-edit').length,
    regression: overhead.filter((e) => e.regression === true).length,
    residualThinking: calls.filter((c) => /<\/?think>/.test(c.text)).length,
    truncated: calls.filter((c) => c.finish === 'length').length,
  };
}

export function stats(rows: Row[]) {
  if (!rows.length) throw Error('Missing rows');
  const byArm = [...new Set(rows.map((r) => r.arm))]
    .sort()
    .map((arm) => ({ arm, ...group(rows.filter((r) => r.arm === arm)) }));
  const paired = byArm.flatMap((reference) =>
    byArm
      .filter((v) => v.arm !== reference.arm)
      .map((v) => {
        const deltas = v.perTask.map((t, i) => {
          const base = reference.perTask[i];
          if (base?.task !== t.task) throw Error('Unpaired task');
          return { quality: t.rate - base.rate, time: t.ms - base.ms };
        });
        return {
          arm: v.arm,
          reference: reference.arm,
          quality: mean(deltas.map((t) => t.quality)),
          timeMs: mean(deltas.map((t) => t.time)),
          ci: pairedCI(deltas.map((t) => t.quality)),
        };
      }),
  );
  return { byArm, paired };
}
