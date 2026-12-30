import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { record } from '../bridge.mts';
import { exactPaired } from '../confirmation/compare.mts';
import { fileHash } from '../manifest.mts';
import { pairedCI } from '../statistics.mts';
import { analyzeTransfer } from '../transfer/stats.mts';
import { readTransfer } from '../transfer/study.mts';
import type { Row } from '../transfer/trial.mts';
import { type OneShotRow, readOneShot } from './one-shot.mts';
import { verifyPlan } from './plan.mts';

function first(row: Row | OneShotRow) {
  const c = row.events.find((e) => e.kind === 'completion')?.data;
  return record(c) && record(c.usage) ? c.usage : null;
}

function piStats(rows: OneShotRow[]) {
  const values = rows.map((r) => r.result);
  const passed = values.filter((r) => r.pass).length;
  const errors = values.filter((r) => r.error !== null).length;
  const ms = values.reduce((total, r) => total + r.ms, 0);
  const tokens = errors ? null : values.reduce((t, r) => t + (r.input ?? 0) + (r.output ?? 0), 0);
  return {
    arm: 'pi' as const,
    n: rows.length,
    passed,
    checks: values.reduce((v, r) => v + r.checks, 0),
    calls: values.reduce((v, r) => v + r.calls, 0),
    errors,
    ms,
    tokens,
    msPerPass: passed ? ms / passed : null,
    tokensPerPass: passed && tokens !== null ? tokens / passed : null,
  };
}

export function comparePi(pi: OneShotRow[], rows: Row[]) {
  const summary = analyzeTransfer(rows);
  if (pi.length !== summary.pairs.length) throw Error('Missing Pi reference');
  const pairs = summary.pairs.map((pair) => {
    const ref = pi.find((r) => r.task === pair.task);
    if (!ref) throw Error('Unpaired Pi reference');
    const start = first(ref);
    const shared = rows.filter((r) => r.task === pair.task && r.arm !== 'searchOnly').map(first);
    return {
      ...pair,
      pi: ref.result.pass,
      alignedPrompt: !!start && shared.every((s) => s?.rendered === start.rendered),
      alignedText: !!start && shared.every((s) => s?.text === start.text),
    };
  });
  const diff = pairs.map((p) => Number(p.adaptive) - Number(p.pi));
  const wins = diff.filter((v) => v > 0).length;
  const losses = diff.filter((v) => v < 0).length;
  const vsPi = {
    wins,
    losses,
    ties: diff.length - wins - losses,
    delta: (wins - losses) / diff.length,
    ci: new Set(diff).size > 1 ? pairedCI(diff) : null,
    exactP: exactPaired(wins, losses),
  };
  return { ...summary, pairs, vsPi, groups: [piStats(pi), ...summary.groups] };
}

export async function supplementalStudy(prefix: string) {
  const baseline = prefix + '-pi.jsonl';
  const experiment = prefix + '.jsonl';
  const pi = await readOneShot(baseline);
  const extra = await readTransfer(experiment);
  const header = (path: string) => JSON.parse(readFileSync(path, 'utf8').split('\n', 1)[0]);
  const a = header(baseline);
  const b = header(experiment);
  const plan = verifyPlan();
  if (
    pi.key !== plan.key ||
    pi.engine.effectiveMode !== 'greedy_search' ||
    !Object.entries(plan.locked).every(
      ([path, hash]) => a.sources[path] === hash && b.sources[path] === hash,
    ) ||
    pi.key !== extra.key ||
    pi.model !== extra.model ||
    pi.revision !== extra.revision ||
    !isDeepStrictEqual(a.engine, b.engine) ||
    !isDeepStrictEqual(a.pi, b.pi) ||
    b.policy.pack !== 'disabled' ||
    b.policy.toolsExecuted !== 0
  )
    throw Error('Different configurations in the two blocks');
  return {
    key: pi.key,
    model: pi.model,
    revision: pi.revision,
    format: pi.engine.format,
    checksums: [fileHash(baseline), fileHash(experiment)],
    ...comparePi(pi.rows, extra.rows),
  };
}
