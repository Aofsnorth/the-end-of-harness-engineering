import { record, isMeasurement } from '../bridge.mts';
import { pairedCI } from '../statistics.mts';
import type { Row } from '../study.mts';
import { arms } from './protocol.mts';

function history(row: Row) {
  const calls = row.events.flatMap((e) =>
    e.kind === 'completion' && record(e.data) && isMeasurement(e.data.usage) ? [e.data.usage] : [],
  );
  const decision = row.events.find((e) => e.kind === 'policy.evolution.decision')?.data;
  return { calls, decision: record(decision) ? decision : null };
}

// Exact conditional two-sided test for the discordant pairs in this small, binary design.
export function exactPaired(wins: number, losses: number) {
  const n = wins + losses;
  if (!Number.isInteger(wins) || !Number.isInteger(losses) || Math.min(wins, losses) < 0 || n > 12)
    throw Error('Expected at most twelve binary pairs');
  if (!n) return null;
  let coefficient = 1,
    sum = 1;
  for (let i = 1; i <= Math.min(wins, losses); i++) {
    coefficient = (coefficient * (n - i + 1)) / i;
    sum += coefficient;
  }
  return Math.min(1, (2 * sum) / 2 ** n);
}

function contrast(deltas: number[]) {
  const wins = deltas.filter((d) => d === 1).length;
  const losses = deltas.filter((d) => d === -1).length;
  const ties = deltas.length - wins - losses;
  return {
    wins,
    ties,
    losses,
    delta: (wins - losses) / deltas.length,
    ci: new Set(deltas).size > 1 ? pairedCI(deltas) : null,
    exactP: exactPaired(wins, losses),
  };
}

export function compare(rows: Row[]) {
  const tasks = [...new Set(rows.map((r) => r.task))].sort();
  if (tasks.length !== 12 || rows.length !== tasks.length * arms.length)
    throw Error('Missing task pairs');
  const pairs = tasks.map((task) => {
    const [pi, retry, adaptive] = arms.map((arm) => {
      const candidate = rows.find((row) => row.task === task && row.arm === arm && row.rep === 1);
      if (!candidate) throw Error('Unpaired confirmation arm');
      return candidate;
    });
    const [a, b, c] = [pi, retry, adaptive].map(history);
    const firsts = [a, b, c].map((x) => x.calls[0]);
    const samePrompt = firsts.every((call) => call && call.rendered === firsts[0].rendered);
    const sameOutput = samePrompt && firsts.every((call) => call.text === firsts[0].text);
    const revised = b.calls.length > 1 || c.calls.length > 1;
    const sameRevision = revised
      ? !!b.calls[1] && !!c.calls[1] && b.calls[1].rendered === c.calls[1].rendered
      : null;
    const route = adaptive.result.error
      ? 'error'
      : !adaptive.result.pass
        ? 'failed'
        : c.calls.length === 1
          ? 'direct'
          : c.calls.length === 2
            ? 'revision'
            : c.decision?.action === 'accept'
              ? 'selected'
              : 'fallback';
    return {
      task,
      pi: pi.result.pass,
      retry: retry.result.pass,
      adaptive: adaptive.result.pass,
      samePrompt,
      sameOutput,
      sameRevision,
      route,
      selector: c.decision !== null,
      validEdit: c.decision !== null && c.decision.reason !== 'invalid-edit',
    };
  });
  return {
    pairs,
    vsPi: contrast(pairs.map((p) => Number(p.adaptive) - Number(p.pi))),
    vsRetry: contrast(pairs.map((p) => Number(p.adaptive) - Number(p.retry))),
  };
}
