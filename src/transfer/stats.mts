import { record } from '../bridge.mts';
import { pairedCI } from '../statistics.mts';
import { exactPaired } from '../confirmation/compare.mts';
import { arms } from './protocol.mts';
import type { Row } from './trial.mts';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
function group(rows: Row[]) {
  const passed = rows.filter((r) => r.result.pass).length;
  const time = rows.map((r) => r.result.ms).sort((a, b) => a - b);
  const ms = sum(time);
  const errors = rows.filter((r) => r.result.error !== null).length;
  const input = errors ? null : sum(rows.map((r) => r.result.input ?? 0));
  const output = errors ? null : sum(rows.map((r) => r.result.output ?? 0));
  const tokens = input === null || output === null ? null : input + output;
  const measures = historyAll(rows);
  return {
    passed,
    n: rows.length,
    calls: sum(rows.map((r) => r.result.calls)),
    checks: sum(rows.map((r) => r.result.checks)),
    errors,
    timeouts: rows.filter((r) => r.result.error === 'timeout').length,
    ms,
    medianMs: (time[5] + time[6]) / 2,
    p95Ms: time[11],
    peakBytes: measures.length ? Math.max(...measures.map((c) => Number(c.peakBytes))) : null,
    input,
    output,
    tokens,
    msPerPass: passed ? ms / passed : null,
    tokensPerPass: passed && tokens !== null ? tokens / passed : null,
  };
}

function historyAll(rows: Row[]) {
  return rows.flatMap((r) =>
    r.events.flatMap((e) =>
      e.kind === 'completion' && record(e.data) && record(e.data.usage) ? [e.data.usage] : [],
    ),
  );
}
function paired(deltas: number[]) {
  const wins = deltas.filter((d) => d > 0).length,
    losses = deltas.filter((d) => d < 0).length;
  return {
    wins,
    losses,
    ties: deltas.length - wins - losses,
    delta: sum(deltas) / deltas.length,
    ci: new Set(deltas).size > 1 ? pairedCI(deltas) : null,
    exactP: exactPaired(wins, losses),
  };
}
export function analyzeTransfer(rows: Row[]) {
  const tasks = [...new Set(rows.map((r) => r.task))].sort();
  if (tasks.length !== 12 || rows.length !== tasks.length * arms.length)
    throw Error('Incomplete transfer design');
  const pairs = tasks.map((task) => {
    const [base, format, repair, search] = arms.map((arm) => {
      const item = rows.find((r) => r.task === task && r.arm === arm);
      if (!item) throw Error('Missing transfer pair');
      return item;
    });
    const decision = repair.events.find((e) => e.kind === 'policy.repair.result')?.data;
    const first = [base, format, repair].map((r) => historyAll([r])[0]);
    return {
      task,
      retry: base.result.pass,
      formatted: format.result.pass,
      adaptive: repair.result.pass,
      search: search.result.pass,
      route: !repair.result.pass ? 'failed' : record(decision) ? String(decision.route) : 'unknown',
      samePrompt: first.every((c) => c && c.rendered === first[0].rendered),
      sameOutput: first.every((c) => c && c.text === first[0].text),
    };
  });
  return {
    groups: arms.map((arm) => ({ arm, ...group(rows.filter((row) => row.arm === arm)) })),
    pairs,
    vsRetry: paired(pairs.map((p) => Number(p.adaptive) - Number(p.retry))),
    vsFormat: paired(pairs.map((p) => Number(p.adaptive) - Number(p.formatted))),
    vsSearch: paired(pairs.map((p) => Number(p.adaptive) - Number(p.search))),
  };
}
