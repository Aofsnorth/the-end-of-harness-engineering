import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { count, record } from '../bridge.mts';
import { random } from '../design.mts';
import { fileHash, sha } from '../manifest.mts';
import { policy } from '../v7/policy.mts';
import { planFor } from '../v7/protocol.mts';
import { arms, type Observation, type Slot } from './strategy.mts';

export const configPath = 'data/v9/study.json';
export const lockPath = 'data/v9/study.sha256';
export const localKeys = ['lfm3', 'nanbeige', 'qwen-coder'] as const;
export const traceKeys = ['dory1', 'dory2', 'dory3', 'dory4'] as const;
export type LocalKey = (typeof localKeys)[number];
export type TraceKey = (typeof traceKeys)[number];
const UUID = /^(?:v8gpu|dory|v8)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function load(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function design() {
  const base = planFor('data/v7/pilot.json');
  const config: unknown = load(configPath);
  const previous: unknown = load('data/v8/study.json');
  if (
    !record(config) ||
    config.schema !== 'TEOHE-v9-1' ||
    !count(config.seed) ||
    config.seed > 4294967295 ||
    !count(config.apiCalls) ||
    config.apiCalls < 1 ||
    !count(config.apiTokens) ||
    config.apiTokens < base.limits.context ||
    !record(config.api) ||
    !Object.keys(config.api).length ||
    !Object.keys(config.api).every((id) => /^[\w][\w./-]{0,100}$/.test(id)) ||
    !Object.values(config.api).every((n) => count(n) && n >= 1 && n <= base.limits.context) ||
    !record(config.baselines) ||
    !isDeepStrictEqual(Object.keys(config.baselines).sort(), [...localKeys, ...traceKeys].sort()) ||
    !Object.values(config.baselines).every((id) => typeof id === 'string' && UUID.test(id)) ||
    new Set(Object.values(config.baselines)).size !== Object.keys(config.baselines).length ||
    !record(previous) ||
    previous.schema !== 'TEOHE-v8-study-1' ||
    typeof previous.prompt !== 'string' ||
    !previous.prompt.trim() ||
    !count(previous.maxOutput) ||
    previous.maxOutput !== 96 ||
    previous.temperature !== 0 ||
    !count(previous.gatewayPort) ||
    previous.gatewayPort < 1 ||
    previous.gatewayPort > 65535
  )
    throw Error('invalid-v9-study');
  const { initialChecks } = policy({ initialChecks: config.initialChecks });
  if (initialChecks !== 32 || previous.initialChecks !== initialChecks)
    throw Error('unexpected-initial-checks');
  const v6: unknown = load('data/v6/plan.json');
  const transfer: unknown = load('data/transfer-plan.json');
  const profiles = Object.fromEntries(
    localKeys.map((key) => {
      const profile: unknown = load('data/profiles/' + key + '.json');
      const source = key === 'qwen-coder' ? transfer : v6;
      if (
        !record(profile) ||
        !record(source) ||
        !record(source.profiles) ||
        !isDeepStrictEqual(profile, source.profiles[key]) ||
        profile.maxOutput !== previous.maxOutput ||
        typeof profile.model !== 'string'
      )
        throw Error('changed-profile');
      return [key, profile];
    }),
  );
  const tasks = base.config.tasks as string[];
  const order: Slot[] = [];
  for (const task of tasks) for (const arm of arms) order.push({ task, arm });
  const rng = random(config.seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor((i + 1) * rng());
    [order[i], order[j]] = [order[j], order[i]];
  }
  const localCount = order.filter((slot) => slot.arm === 'teohe9').length;
  if (localCount !== tasks.length) throw Error('unpaired-local-schedule');
  const localCalls = base.limits.calls * localCount;
  const localTokens = localCalls * base.limits.context;
  const files = [
    configPath,
    'data/v8/study.json',
    'data/transfer-plan.json',
    'data/profiles/qwen-coder.json',
    'data/harness-plan.json',
    'scripts/v9.mts',
    'src/v9/study.mts',
    'src/v9/strategy.mts',
    'live/v9.py',
    'live/v8_cpu.py',
    'src/api/gateway.mts',
    ...['design', 'dispatch', 'provider', 'trial', 'study', 'clis', 'omp'].map(
      (id) => 'src/v8/' + id + '.mts',
    ),
    ...['claude', 'opencode', 'deepseek', 'minimax', 'wire'].map(
      (id) => 'src/harness/' + id + '.mts',
    ),
  ];
  const sources = { ...base.sources };
  for (const file of files) sources[file] = fileHash(file);
  const pinned = JSON.parse(readFileSync('data/v6/lfm3.jsonl', 'utf8').split('\n', 1)[0]).pi;
  return {
    seed: config.seed,
    order,
    tasks,
    models: Object.keys(config.api) as string[],
    shared: tasks,
    initialChecks,
    maxCallsPerModel: localCalls,
    maxTokensPerModel: localTokens,
    prompt: previous.prompt,
    maxOutput: previous.maxOutput,
    temperature: previous.temperature,
    gatewayPort: previous.gatewayPort,
    sources,
    limits: base.limits,
    checkLimit: base.checkLimit,
    evaluator: base.evaluator,
    pi: { version: String(pinned.version), bundle: String(pinned.bundle) },
    api: config.api as Record<string, number>,
    apiCalls: config.apiCalls,
    apiTokens: config.apiTokens,
    baselines: config.baselines as Record<string, string>,
    profiles,
  };
}
export type Plan = ReturnType<typeof design>;

export function apiPlan(plan: Plan, model: string): Plan {
  if (!Object.hasOwn(plan.api, model)) throw Error('unplanned-api-model');
  return {
    ...plan,
    maxOutput: plan.api[model],
    maxCallsPerModel: plan.apiCalls,
    maxTokensPerModel: plan.apiTokens,
  };
}

export function locked() {
  const plan = design();
  if (readFileSync(lockPath, 'utf8').trim() !== sha(JSON.stringify(plan)))
    throw Error('changed-design');
  return plan;
}

export function summarize(rows: Observation[], setup: number) {
  return {
    kind: 'summary',
    groups: arms.map((arm) => {
      const results = rows.filter((row) => row.arm === arm).map((row) => row.result);
      const sum = (fn: (result: Observation['result']) => number) =>
        results.reduce((total, result) => total + fn(result), 0);
      const errors = sum((result) => Number(!!result.error));
      const passed = sum((result) => Number(result.pass));
      const charge = results.length ? setup : 0;
      const ms = charge + sum((result) => result.ms);
      const tokens = results.some((result) => result.input === null || result.output === null)
        ? null
        : sum((result) => (result.input ?? 0) + (result.output ?? 0));
      return {
        arm,
        n: results.length,
        passed,
        errors,
        calls: sum((result) => result.calls),
        localPass: sum((result) => Number(result.pass && !result.calls)),
        setup: charge,
        ms,
        tokens,
        msPerPass: passed && !errors ? ms / passed : null,
        tokensPerPass: passed && !errors && tokens !== null ? tokens / passed : null,
      };
    }),
  };
}
