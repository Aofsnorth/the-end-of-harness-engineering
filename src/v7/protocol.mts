import { readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { record, count } from '../bridge.mts';
import { random } from '../design.mts';
import { fileHash, sha } from '../manifest.mts';
import { frozen as frozen6, identity, path as plan6 } from '../v6/protocol.mts';
import { arms } from '../v6/strategy.mts';
import { initialChecks } from '../v6/evolve.mts';
import { policy } from './policy.mts';
import { catalog } from './tools.mts';
import type { Slot, Variant } from './trial.mts';
import { work } from './work.mts';

const variants: readonly Variant[] = [...arms, 'v7Core', 'v7Hybrid', 'teohe7'];
const paths = [
  'strategy',
  'trial',
  'traffic',
  'tools',
  'work',
  'prompt',
  'policy',
  'protocol',
  'study',
  'summary',
  'snapshots',
].map((s) => 'src/v7/' + s + '.mts');
const locks = [
  plan6,
  ...paths,
  'scripts/v7.mts',
  'live/v7.py',
  'live/v7_server.py',
  'live/v7_http.py',
  'live/cpu.py',
  'live/cpu/serve.py',
  'live/cpu/uv.lock',
  'live/cpu/pyproject.toml',
  'live/pi/package-lock.json',
  'live/portable_serve.py',
  'live/portable_runtime.py',
  'live/nanbeige_runtime.py',
  'live/requirements-win.txt',
  'live/requirements-nanbeige-win.txt',
  'live/nanbeige_checkpoint.py',
  'live/fetch_profile.py',
  'live/checkpoint.py',
  'live/runtime.py',
  'scripts/audit_prompts.py',
  'scripts/replica_setup.py',
  'src/trace.mts',
  'src/v6/grade.mts',
  'pi.mts',
  'pixi.lock',
];
const fragment = (id: string) => 'docs/prompts/v7/' + id + '.md';
export function hints() {
  const read = (id: string) => readFileSync(fragment(id), 'utf8').trim().replaceAll('\r\n', '\n');
  return { format: read('format'), counterexample: read('counterexample') };
}

function list(value: unknown, label: string) {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((x: unknown) => typeof x === 'string' && /^[a-zA-Z0-9-]{1,60}$/.test(x)) ||
    new Set(value).size !== value.length
  )
    throw Error('Invalid ' + label);
  return value.map((x: string) => x);
}
function tolerance(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)
    throw Error('Invalid tolerance');
  return value;
}
function config(input: unknown) {
  if (
    !record(input) ||
    input.schema !== 'TEOHE-v7-config-1' ||
    !count(input.seed) ||
    input.seed > 4294967295 ||
    !count(input.repeats) ||
    input.repeats < 1 ||
    input.repeats > 100 ||
    !count(input.maxTrials) ||
    !record(input.thresholds) ||
    !Array.isArray(input.options) ||
    input.options.length < 2 ||
    input.options[0] !== initialChecks ||
    !isDeepStrictEqual(input.tools, catalog)
  )
    throw Error('Invalid V7 configuration');
  const options = input.options.map(
    (initialChecks: unknown) => policy({ initialChecks }).initialChecks,
  );
  if (options.some((v, i) => i > 0 && v <= options[i - 1])) throw Error('Invalid edit limits');
  const arms = list(input.arms, 'arms').map((key) => {
    const arm = variants.find((a) => a === key);
    if (!arm) throw Error('Unrecognized arm ' + key);
    return arm;
  });
  if (!arms.includes('teohe6') || !arms.includes('teohe7')) throw Error('Missing comparison');
  const result = {
    schema: input.schema,
    seed: input.seed,
    profiles: list(input.profiles, 'profiles'),
    tasks: list(input.tasks, 'tasks'),
    arms,
    repeats: input.repeats,
    development: list(input.development, 'development'),
    validation: list(input.validation, 'validation'),
    options,
    thresholds: {
      timeTolerance: tolerance(input.thresholds.timeTolerance),
      tokenTolerance: tolerance(input.thresholds.tokenTolerance),
    },
    tools: catalog,
    maxTrials: input.maxTrials,
  };
  if (!isDeepStrictEqual(input, result)) throw Error('Unrecognized configuration field');
  return result;
}

export function schedule(raw: unknown) {
  const cfg = config(raw);
  const rng = random(cfg.seed);
  const order: Slot[] = [];
  const families = new Set<string>();
  const append = (
    phase: Slot['phase'],
    tasks: string[],
    methods: readonly Slot['arm'][],
    repeats = 1,
  ) => {
    const block: Slot[] = [];
    for (const task of tasks) {
      const name = work(task, phase).task.family;
      if (families.has(name)) throw Error('Overlapping families');
      families.add(name);
      for (let repeat = 0; repeat < repeats; repeat++)
        for (const arm of methods) block.push({ phase, arm, task, repeat });
    }
    for (let i = block.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [block[i], block[j]] = [block[j], block[i]];
    }
    order.push(...block);
  };
  append('development', cfg.development, ['parent']);
  append('validation', cfg.validation, ['parent', 'candidate']);
  append('evaluation', cfg.tasks, cfg.arms, cfg.repeats);
  if (order.length > cfg.maxTrials) throw Error('Study exceeds trial allowance');
  return { config: cfg, order };
}

export function design(file: string) {
  if (!/^data\/v7\/[a-z0-9][a-z0-9_-]*\.json$/.test(file))
    throw Error('Use a local V7 configuration');
  const ref = frozen6();
  const { config, order } = schedule(JSON.parse(readFileSync(file, 'utf8')));
  const files = [
    file,
    fragment('format'),
    fragment('counterexample'),
    ...locks,
    ...config.profiles.map((p) => 'data/profiles/' + p + '.json'),
  ];
  const sources = Object.fromEntries(
    files.map((f) => {
      if (!lstatSync(f).isFile()) throw Error('Unexpected source type ' + f);
      return [f, fileHash(f)];
    }),
  );
  for (const key of config.profiles) {
    const p = identity(key, ref).profile;
    if (!isDeepStrictEqual(p, JSON.parse(readFileSync('data/profiles/' + key + '.json', 'utf8'))))
      throw Error('Profile mismatch');
  }
  return {
    file,
    config,
    order,
    sources,
    evaluator: ref.evaluator,
    limits: ref.limits,
    checkLimit: ref.checkLimit,
  };
}

export type Plan = ReturnType<typeof design>;
export function planFor(file: string, freeze = false) {
  const plan = design(file);
  const path = file.replace(/\.json$/, '.plan.json');
  if (freeze) writeFileSync(path, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' });
  if (!isDeepStrictEqual(JSON.parse(readFileSync(path, 'utf8')), plan))
    throw Error('Changed V7 plan ' + file);
  return plan;
}

export function profileFor(key: string, plan: Plan) {
  if (!plan.config.profiles.includes(key)) throw Error('Unplanned model');
  return identity(key, frozen6()).profile;
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (record(value))
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(value[k]))
        .join(',') +
      '}'
    );
  if (value === undefined || (typeof value === 'number' && !Number.isFinite(value)))
    throw Error('Invalid identity');
  return JSON.stringify(value);
}
export function namespace(engine: Record<string, unknown>, plan: Plan) {
  const { hardware, probe, memory, ...stable } = engine;
  if (
    !hardware ||
    !probe ||
    engine.effectiveMode !== 'greedy_search' ||
    typeof engine.templateSha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(engine.templateSha256)
  )
    throw Error('Missing V7 engine evidence');
  return sha(canonical({ provider: 'teohe-local', stable, plan }));
}
