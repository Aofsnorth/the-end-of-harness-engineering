import { readFileSync } from 'node:fs';
import { count, record } from '../bridge.mts';
import { random } from '../design.mts';
import { fileHash, sha } from '../manifest.mts';
import { planFor } from '../v7/protocol.mts';
import { policy } from '../v7/policy.mts';

export const core = ['direct', 'pi', 'retry4', 'teohe6', 'v7Hybrid', 'teohe8'] as const;
export const clients = ['deepseek', 'minimax', 'omp', 'opencode', 'claude'] as const;
export type Arm = (typeof core)[number] | (typeof clients)[number];
export type Slot = { task: string; arm: Arm };
const config = 'data/v8/study.json';

export function study() {
  const base = planFor('data/v7/pilot.json');
  const v: unknown = JSON.parse(readFileSync(config, 'utf8'));
  if (
    !record(v) ||
    v.schema !== 'TEOHE-v8-study-1' ||
    !count(v.seed) ||
    !count(v.maxOutput) ||
    v.maxOutput !== 96 ||
    !count(v.maxCallsPerModel) ||
    !v.maxCallsPerModel ||
    !count(v.maxTokensPerModel) ||
    v.maxTokensPerModel < base.limits.context ||
    !count(v.gatewayPort) ||
    v.gatewayPort < 1 ||
    v.gatewayPort > 65535 ||
    v.temperature !== 0 ||
    !Array.isArray(v.models) ||
    !v.models.length ||
    new Set(v.models).size !== v.models.length ||
    !v.models.every((id: unknown) => typeof id === 'string' && /^[\w][\w./-]{0,100}$/.test(id)) ||
    typeof v.prompt !== 'string' ||
    !v.prompt.trim() ||
    !Array.isArray(v.sharedTasks) ||
    !v.sharedTasks.length ||
    new Set(v.sharedTasks).size !== v.sharedTasks.length ||
    !v.sharedTasks.every((t) => base.config.tasks.includes(t)) ||
    JSON.stringify(v.core) !== JSON.stringify(core) ||
    JSON.stringify(v.additional) !== JSON.stringify(clients)
  )
    throw Error('invalid-study');
  const { maxOutput, temperature, maxCallsPerModel, maxTokensPerModel, gatewayPort, seed, prompt } =
    v;
  const models = v.models as string[];
  const shared = v.sharedTasks as string[];
  const { initialChecks } = policy({ initialChecks: v.initialChecks });
  const order: Slot[] = [];
  for (const task of base.config.tasks) {
    for (const arm of core) order.push({ task, arm });
    if (shared.includes(task)) for (const arm of clients) order.push({ task, arm });
  }
  const rng = random(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor((i + 1) * rng());
    [order[i], order[j]] = [order[j], order[i]];
  }
  const files = [
    config,
    'data/v7/pilot.plan.json',
    'data/profiles/qwen-coder.json',
    'scripts/v8.mts',
    'src/api/gateway.mts',
    'src/api/trial.mts',
    'src/api/plan.mts',
    'live/v8_cpu.py',
    ...['design', 'dispatch', 'provider', 'trial', 'study', 'clis', 'omp'].map(
      (id) => 'src/v8/' + id + '.mts',
    ),
  ];
  const sources = Object.fromEntries(files.map((f) => [f, fileHash(f)]));
  const pinned = JSON.parse(readFileSync('data/v6/lfm3.jsonl', 'utf8').split('\n', 1)[0]).pi;
  return {
    seed,
    order,
    models,
    shared,
    initialChecks,
    maxCallsPerModel,
    maxTokensPerModel,
    prompt,
    maxOutput,
    temperature,
    gatewayPort,
    sources,
    limits: base.limits,
    checkLimit: base.checkLimit,
    evaluator: base.evaluator,
    pi: { version: String(pinned.version), bundle: String(pinned.bundle) },
  };
}
export type Study = ReturnType<typeof study>;
export function locked() {
  const design = study();
  if (readFileSync('data/v8/study.sha256', 'utf8').trim() !== sha(JSON.stringify(design)))
    throw Error('changed-design');
  return design;
}
