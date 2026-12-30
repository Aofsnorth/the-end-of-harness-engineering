import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { count, record } from '../bridge.mts';
import { sha, fileHash } from '../manifest.mts';
import { validateEngine } from '../portable/adapter.mts';
import { frozen, identity, path } from '../v6/protocol.mts';
import { calibrate } from '../v6/setup.mts';
import { trial, type V6Row } from '../v6/trial.mts';
import { summarize } from '../v6/stats.mts';
import { integrate, integrationHash } from '../v6/integration.mts';

export const config = 'data/cpu-study.json';
const json = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'));
export function planCpu() {
  const source = frozen();
  const conf = json(config);
  if (
    !record(conf) ||
    conf.schema !== 'TEOHE-cpu-1' ||
    !record(conf.runtime) ||
    !Array.isArray(conf.tasks) ||
    conf.tasks.length !== 2 ||
    new Set(conf.tasks).size !== 2 ||
    !conf.tasks.every((task: unknown) => typeof task === 'string' && source.tasks.includes(task))
  )
    throw Error('Invalid CPU demonstration');
  const { phase, profile } = identity(conf.profile, source);
  if (phase !== 'extension') throw Error('The CPU demonstration needs a separate profile');
  const tasks = new Set<unknown>(conf.tasks);
  const order = source.order.filter((s) => tasks.has(s.task));
  const locks = [
    config,
    path,
    'pixi.lock',
    'live/cpu/pyproject.toml',
    'live/cpu/uv.lock',
    'live/cpu/serve.py',
    'live/cpu.py',
    'scripts/cpu-study.mts',
    'scripts/run_cpu.py',
    'src/reproduction/cpu.mts',
    'live/pi/package-lock.json',
  ];
  return {
    schema: conf.schema,
    phase: 'cpu-demo',
    evaluator: source.evaluator,
    limits: source.limits,
    checkLimit: source.checkLimit,
    runtime: conf.runtime,
    profile,
    order,
    code: Object.fromEntries(locks.map((p) => [p, fileHash(p)])),
    integration: integrationHash(),
  };
}

export function validateCpuEngine(value: unknown, plan: ReturnType<typeof planCpu>) {
  const engine = validateEngine(value, plan.profile);
  for (const [key, expected] of Object.entries(plan.runtime))
    if (!isDeepStrictEqual(engine[key], expected)) throw Error('Wrong CPU runtime: ' + key);
  return engine;
}

export async function replayCpu(text: string, runId: string) {
  const [header, ...records] = text.trimEnd().split('\n');
  const h: unknown = JSON.parse(header);
  const plan = planCpu();
  const policy = calibrate();
  if (
    !record(h) ||
    h.id !== runId ||
    h.source !== 'local-inference' ||
    !count(h.setupMs) ||
    !isDeepStrictEqual(h.plan, plan) ||
    !isDeepStrictEqual(h.policy, policy) ||
    records.length !== plan.order.length
  )
    throw Error('Invalid CPU header or schedule');
  validateCpuEngine(h.engine, plan);
  const rows: V6Row[] = [];
  for (const [i, slot] of plan.order.entries()) {
    const item: unknown = JSON.parse(records[i]);
    if (!record(item) || !Array.isArray(item.events)) throw Error('Missing events');
    const row = await trial(slot, plan.profile, policy.selected, { events: item.events });
    if (!isDeepStrictEqual(item, row)) throw Error('CPU replay mismatch at ' + i);
    rows.push(row);
  }
  return {
    id: runId,
    model: plan.profile.model,
    revision: plan.profile.revision,
    setupMs: h.setupMs,
    checksum: sha(text),
    ...summarize(rows, h.setupMs),
    integration: integrate(rows),
  };
}
