import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { type Measurement, type Provider, record } from '../bridge.mts';
import { Budget } from '../budget.mts';
import { baseManifest, fileHash, sha } from '../manifest.mts';
import {
  metadata,
  portable,
  type Profile,
  validateCompletion,
  validateEngine,
} from '../portable/adapter.mts';
import { exposed } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { Tape, stopwatch } from '../trace.mts';
import { gradeTransfer } from '../transfer/grade.mts';
import { transfer } from '../transfer/problems.mts';
import { frozen, planFile, profileFor } from '../transfer/protocol.mts';
import { limits } from '../transfer/trial.mts';

const entry = 'src/supplement/one-shot.mts';
type Input = { provider: Provider } | { events: unknown[] };

export function oneShotPlan(key: string) {
  const design = frozen();
  return {
    schema: 'TEOHE-one-shot-1',
    phase: 'exploratory',
    key,
    profile: profileFor(key),
    evaluator: design.evaluator,
    transferPlan: fileHash(planFile),
    implementation: fileHash(entry),
    limits,
    order: [...new Set(design.order.map((slot) => slot.task))],
  };
}

async function dispatch(provider: Provider, prompt: string, left: number) {
  const signal = AbortSignal.timeout(left);
  try {
    const capture = await provider(prompt, false, left, signal);
    signal.throwIfAborted();
    return capture;
  } catch {
    return { failure: signal.aborted ? 'timeout' : 'provider' };
  }
}

// Same ceiling as transfer. Pi spends at most one call and never gets development feedback.
export async function playOneShot(task: string, profile: Profile, input: Input) {
  const exercise = transfer.find((t) => t.id === task);
  if (!exercise) throw Error('Unknown one-shot task');
  const tape = new Tape('events' in input ? input.events : undefined);
  const elapsed = stopwatch(tape);
  const budget = new Budget(limits, elapsed);
  const initial = inspect(exercise, exercise.original);
  if (!initial) throw Error('Initial patch unexpectedly passes');
  const problem = exposed(exercise);
  tape.record('snapshot', { ...problem, initial, original: exercise.original });
  const left = budget.remaining().ms;
  let error: string | null = left ? null : 'timeout';
  let answer = '';
  let usage: Measurement | null = null;
  if (left) {
    const release = budget.take();
    tape.record('dispatch', { role: 'worker', prompt: problem.prompt });
    const reply =
      'provider' in input ? await dispatch(input.provider, problem.prompt, left) : undefined;
    const raw = tape.sample('completion', reply);
    if (record(raw) && (raw.failure === 'timeout' || raw.failure === 'provider')) {
      if (!isDeepStrictEqual(raw, { failure: raw.failure })) throw Error('Ambiguous failure');
      error = raw.failure;
    } else {
      const value = validateCompletion(raw, problem.prompt, profile);
      if (!value.usage) throw Error('Missing one-shot usage');
      usage = value.usage;
      answer = value.answer;
    }
    release(usage ? usage.input + usage.output : null);
  }
  if (budget.remaining().active) throw Error('Unfinished one-shot call');
  const before = elapsed();
  const dev = !error && inspect(exercise, answer) === '';
  const checked = !error && gradeTransfer(exercise, answer);
  const ms = elapsed();
  if (ms > limits.ms) error = 'timeout';
  const result = {
    answer,
    dev,
    error,
    pass: !error && checked,
    ms,
    verifyMs: ms - before,
    checks: 0,
    calls: left ? 1 : 0,
    input: error ? null : (usage?.input ?? null),
    output: error ? null : (usage?.output ?? null),
  };
  tape.record('score', result);
  tape.done();
  return { arm: 'pi' as const, task, events: tape.events, result };
}

export type OneShotRow = Awaited<ReturnType<typeof playOneShot>>;

export async function readOneShot(path: string) {
  const text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  if (sha(text) !== readFileSync(path + '.sha256', 'utf8').trim())
    throw Error('One-shot checksum mismatch');
  const [line, ...lines] = text.trimEnd().split('\n');
  const head: unknown = JSON.parse(line);
  if (!record(head) || typeof head.key !== 'string') throw Error('Invalid one-shot header');
  const plan = oneShotPlan(head.key);
  if (
    head.source !== 'local-inference' ||
    !record(head.pi) ||
    head.pi.version !== '1.12.0' ||
    !record(head.policy) ||
    head.policy.pack !== 'disabled' ||
    head.policy.toolsExecuted !== 0 ||
    !record(head.sources) ||
    head.sources[entry] !== plan.implementation ||
    !Object.entries(plan).every(([key, value]) => isDeepStrictEqual(head[key], value)) ||
    lines.length !== plan.order.length
  )
    throw Error('Invalid one-shot manifest or count');
  const engine = validateEngine(head.engine, plan.profile);
  const rows: OneShotRow[] = [];
  for (const [index, task] of plan.order.entries()) {
    const raw: unknown = JSON.parse(lines[index]);
    if (!record(raw) || !Array.isArray(raw.events)) throw Error('Missing one-shot events');
    const row = await playOneShot(task, plan.profile, { events: raw.events });
    if (!isDeepStrictEqual(raw, row)) throw Error('One-shot replay mismatch ' + index);
    rows.push(row);
  }
  return {
    key: plan.key,
    model: plan.profile.model,
    revision: plan.profile.revision,
    engine,
    rows,
  };
}

export async function oneShot(args: string[]) {
  const [command, key, name, portText] = args;
  if (command === 'audit' && args.length === 2) {
    const { model, rows } = await readOneShot(key);
    console.log(model, 'Pi', rows.filter((r) => r.result.pass).length, '/', rows.length);
    return;
  }
  if (command !== 'live' || args.length !== 4 || !/^[a-z0-9-]{1,64}$/.test(name))
    throw Error('one-shot live <profile> <name> <port> | audit <file>');
  const path = 'logs/' + name + '.jsonl';
  if (existsSync(path) || existsSync(path + '.sha256')) throw Error('One-shot run already exists');
  const plan = oneShotPlan(key);
  const port = Number(portText);
  const meta = baseManifest(await metadata(port, plan.profile));
  const header = { ...meta, ...plan, policy: { ...meta.policy, pack: 'disabled' } };
  const provider = portable(port, plan.profile);
  mkdirSync('logs', { recursive: true });
  writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx' });
  for (const [i, task] of plan.order.entries()) {
    const row = await playOneShot(task, plan.profile, { provider });
    appendFileSync(path, JSON.stringify(row) + '\n');
    console.log(key, 'Pi', i + 1, '/', plan.order.length, row.result.error ?? 'OK');
  }
  writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
  const { rows } = await readOneShot(path);
  console.log('Verified', rows.length, path);
  if (rows.some((r) => r.result.error)) process.exitCode = 2;
}
