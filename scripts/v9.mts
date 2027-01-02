import { appendFileSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { address } from '../pi.mts';
import { checkPi } from '../src/api/plan.mts';
import { count, record } from '../src/bridge.mts';
import { checkoutInfo, sha } from '../src/manifest.mts';
import { calibrate } from '../src/v6/setup.mts';
import type { Study as V8Study } from '../src/v8/design.mts';
import { provider, type Receipt } from '../src/v8/provider.mts';
import type { Row } from '../src/v8/trial.mts';
import {
  apiPlan,
  design,
  localKeys,
  lockPath,
  locked,
  summarize,
  traceKeys,
  type Plan,
} from '../src/v9/study.mts';
import { evaluate, playback, type Observation, type Slot } from '../src/v9/strategy.mts';

const apiKey = process.env.NINEROUTER_KEY;
delete process.env.NINEROUTER_KEY;
const encode = (value: unknown) => JSON.stringify(value) + '\n';
const [mode, ...args] = process.argv.slice(2);
const idPattern = /^v9-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sourcePattern = /^(?:v8gpu|dory|v8)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function ensureLogs() {
  mkdirSync('logs', { recursive: true });
  if (!lstatSync('logs').isDirectory()) throw Error('v9-logs');
}

function logPaths(id: string) {
  if (!idPattern.test(id)) throw Error('v9-id');
  ensureLogs();
  return 'logs/' + id + '.jsonl';
}

function verifyLog(id: string) {
  const path = logPaths(id);
  if (!lstatSync(path).isFile() || !lstatSync(path + '.sha256').isFile()) throw Error('unsafe-log');
  const raw = readFileSync(path);
  if (sha(raw) !== readFileSync(path + '.sha256', 'utf8').trim()) throw Error('v9-checksum');
  const [head, ...lines] = raw
    .toString('utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
  const footer = lines.pop();
  if (!record(head) || head.id !== id) throw Error('v9-header');
  return { path, raw, head, rows: lines as Record<string, unknown>[], footer };
}

type BaselineHead = Record<string, unknown> & {
  id: string;
  backend: string;
  model: string;
  setup: number;
  loops?: number;
};
type Baseline = {
  id: string;
  digest: string;
  head: BaselineHead;
  rows: Row[];
  footer: Record<string, unknown>;
};

function readBaseline(id: string, model?: string): Baseline {
  if (!sourcePattern.test(id)) throw Error('baseline-id');
  const path = 'logs/' + id + '.jsonl';
  if (!lstatSync(path).isFile() || !lstatSync(path + '.sha256').isFile())
    throw Error('missing-baseline');
  const raw = readFileSync(path);
  const digest = sha(raw);
  if (digest !== readFileSync(path + '.sha256', 'utf8').trim()) throw Error('baseline-checksum');
  const [head, ...lines] = raw
    .toString('utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
  const footer = lines.pop();
  if (
    !record(head) ||
    head.id !== id ||
    !count(head.setup) ||
    typeof head.model !== 'string' ||
    head.backend !== 'local' ||
    !record(footer) ||
    footer.kind !== 'summary' ||
    (head.loops !== undefined && (!count(head.loops) || head.loops < 1 || head.loops > 4)) ||
    !lines.every(record)
  )
    throw Error('baseline-header');
  if (model !== undefined && head.model !== model) throw Error('baseline-model');
  return { id, digest, head: head as BaselineHead, rows: lines as Row[], footer };
}

function baselineRow(baseline: Baseline, task: string) {
  const matches = baseline.rows.filter((row) => row.arm === 'v7Hybrid' && row.task === task);
  if (matches.length !== 1) throw Error('baseline-v7-missing');
  return matches[0];
}

function validateEngine(key: string, engine: unknown, plan: Plan) {
  if (!(localKeys as readonly string[]).includes(key)) throw Error('local-key');
  const profile = plan.profiles[key as keyof typeof plan.profiles];
  if (!profile || !record(engine) || typeof profile.model !== 'string') throw Error('v9-engine');
  if (
    !Object.keys(profile).every((name) => isDeepStrictEqual(profile[name], engine[name])) ||
    engine.device !== (key === 'qwen-coder' ? 'cpu' : 'cuda:0') ||
    engine.toolExecution !== false ||
    engine.concurrency !== 1 ||
    engine.effectiveMode !== 'greedy_search' ||
    engine.repetitionPenalty !== 1 ||
    !record(engine.probe) ||
    engine.probe.valid !== true ||
    engine.probe.execution !== false ||
    typeof engine.templateSha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(engine.templateSha256) ||
    engine.format !==
      (profile.format ?? (key === 'qwen-coder' ? 'safetensors FP32' : 'safetensors BF16')) ||
    engine.maxOutput !== plan.maxOutput ||
    (key === 'nanbeige' && (!count(engine.linear4bit) || engine.linear4bit === 0))
  )
    throw Error('v9-engine');
  return profile.model;
}

function staticRow(row: Observation | Row) {
  const result = { ...row.result } as Record<string, unknown>;
  delete result.ms;
  const events = row.events
    .filter((event) => event.kind !== 'elapsed')
    .map((event) => {
      if (event.kind !== 'score') return event;
      const data = { ...(event.data as Record<string, unknown>) };
      delete data.ms;
      return { kind: event.kind, data };
    });
  return { arm: row.arm, task: row.task, result, events };
}

function checkBudget(rows: Observation[], plan: Plan) {
  let calls = 0;
  let tokens = 0;
  for (const row of rows) {
    for (const event of row.events) {
      if (event.kind !== 'receipt') continue;
      const receipt = event.data as Receipt;
      if (!receipt.sent) continue;
      calls++;
      tokens += plan.limits.context;
      if (receipt.reply) tokens += receipt.reply.input + receipt.reply.output - plan.limits.context;
    }
  }
  if (calls > plan.maxCallsPerModel || tokens > plan.maxTokensPerModel) throw Error('v9-budget');
}

function writeRow(path: string, rows: Observation[], slot: Slot, row: Observation) {
  rows.push(row);
  appendFileSync(path, encode(row), { flush: true });
  console.log(
    'v9',
    rows.length,
    slot.arm,
    slot.task,
    row.result.error ?? (row.result.pass ? 'pass' : 'fail'),
    row.result.calls,
  );
}

function rowWithEvents(row: Record<string, unknown>) {
  if (!Array.isArray(row.events)) throw Error('v9-events');
  return row as unknown as Observation;
}

async function run() {
  if (mode === 'freeze' && !args.length) {
    const digest = sha(JSON.stringify(design()));
    writeFileSync(lockPath, digest + '\n', { flag: 'wx' });
    console.log(digest);
    return;
  }
  const plan = locked();
  const protocol = sha(JSON.stringify(plan));
  if (mode === 'check' && !args.length) {
    console.log(protocol);
    return;
  }
  if (mode === 'local' && args.length === 3) {
    const [id, key, portText] = args;
    const port = Number(portText);
    if (!/^\d{1,5}$/.test(portText) || !Number.isInteger(port) || port < 1 || port > 65535)
      throw Error('v9-port');
    ensureLogs();
    const path = logPaths(id);
    const res = await fetch(address(port) + '/meta', {
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!res.ok) throw Error('v9-meta');
    const engine: unknown = await res.json();
    const model = validateEngine(key, engine, plan);
    const baseline = readBaseline(plan.baselines[key], model);
    const start = performance.now();
    const program = calibrate().selected;
    const setup = Math.ceil(performance.now() - start);
    const head = {
      schema: 'TEOHE-v9-1',
      id,
      protocol,
      git: checkoutInfo(process.cwd()),
      node: process.version,
      started: new Date().toISOString(),
      backend: 'local',
      model,
      key,
      engine,
      source: baseline.id,
      sourceSha256: baseline.digest,
      plan,
      program,
      setup,
    };
    writeFileSync(path, encode(head), { flag: 'wx', flush: true });
    const slots = plan.order.filter((slot) => slot.arm === 'teohe9');
    const complete = provider(plan as unknown as V8Study, { model, port });
    const rows: Observation[] = [];
    for (const slot of slots) {
      const row = await evaluate(plan, slot, model, program, { complete });
      writeRow(path, rows, slot, row);
    }
    checkBudget(rows, plan);
    appendFileSync(path, encode(summarize(rows, setup)), { flush: true });
    writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
    return;
  }
  if (mode === 'api' && (args.length === 0 || args.length === 1)) {
    if (!apiKey || apiKey.length < 8) throw Error('missing-key');
    const models = Object.keys(plan.api);
    const target = args[0];
    if (target && !models.includes(target)) throw Error('unplanned-api-model');
    ensureLogs();
    checkPi(plan.pi);
    for (const model of target ? [target] : models) {
      const id = 'v9-' + randomUUID();
      const path = logPaths(id);
      const runPlan = apiPlan(plan, model);
      const start = performance.now();
      const program = calibrate().selected;
      const setup = Math.ceil(performance.now() - start);
      const head = {
        schema: 'TEOHE-v9-1',
        id,
        protocol,
        git: checkoutInfo(process.cwd()),
        node: process.version,
        started: new Date().toISOString(),
        backend: 'api',
        model,
        source: null,
        sourceSha256: null,
        plan: runPlan,
        program,
        setup,
      };
      writeFileSync(path, encode(head), { flag: 'wx', flush: true });
      const complete = provider(runPlan as unknown as V8Study, {
        model,
        port: runPlan.gatewayPort,
        key: apiKey,
      });
      const rows: Observation[] = [];
      for (const slot of plan.order) {
        const row = await evaluate(runPlan, slot, model, program, { complete });
        writeRow(path, rows, slot, row);
      }
      checkBudget(rows, runPlan);
      appendFileSync(path, encode(summarize(rows, setup)), { flush: true });
      writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
    }
    return;
  }
  if (mode === 'trace' && args.length === 2) {
    const [id, key] = args;
    if (!(traceKeys as readonly string[]).includes(key)) throw Error('trace-key');
    ensureLogs();
    const path = logPaths(id);
    const baseline = readBaseline(plan.baselines[key]);
    const model = baseline.head.model;
    const start = performance.now();
    const program = calibrate().selected;
    const setup = Math.ceil(performance.now() - start);
    const head = {
      schema: 'TEOHE-v9-1',
      id,
      protocol,
      git: checkoutInfo(process.cwd()),
      node: process.version,
      started: new Date().toISOString(),
      backend: 'trace',
      model,
      key,
      loops: baseline.head.loops,
      source: baseline.id,
      sourceSha256: baseline.digest,
      plan,
      program,
      setup,
    };
    writeFileSync(path, encode(head), { flag: 'wx', flush: true });
    const slots = plan.order.filter((slot) => slot.arm === 'teohe9');
    const rows: Observation[] = [];
    for (const slot of slots) {
      const complete = playback(baselineRow(baseline, slot.task));
      const row = await evaluate(plan, slot, model, program, { complete });
      writeRow(path, rows, slot, row);
    }
    checkBudget(rows, plan);
    appendFileSync(path, encode(summarize(rows, setup)), { flush: true });
    writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
    return;
  }
  if (mode === 'replay' && args.length === 1) {
    const [id] = args;
    const { path, raw, head, rows, footer } = verifyLog(id);
    const program = calibrate().selected;
    if (
      head.schema !== 'TEOHE-v9-1' ||
      head.protocol !== protocol ||
      head.node !== process.version ||
      head.program !== program ||
      !count(head.setup) ||
      !record(head.git) ||
      typeof head.started !== 'string'
    )
      throw Error('v9-header');
    const slots = plan.order.filter((slot) => slot.arm === 'teohe9');
    if (head.backend === 'local') {
      if (!record(head.plan) || !isDeepStrictEqual(head.plan, plan)) throw Error('v9-plan');
      if (
        typeof head.key !== 'string' ||
        !(localKeys as readonly string[]).includes(head.key) ||
        typeof head.source !== 'string' ||
        plan.baselines[head.key] !== head.source
      )
        throw Error('v9-source');
      const model = validateEngine(head.key, head.engine, plan);
      if (head.model !== model) throw Error('v9-model');
      const baseline = readBaseline(head.source, model);
      if (
        baseline.digest !== head.sourceSha256 ||
        !isDeepStrictEqual(head.loops, baseline.head.loops)
      )
        throw Error('v9-baseline');
      if (rows.length !== slots.length) throw Error('v9-rows');
      const rebuilt: Observation[] = [];
      for (const [index, slot] of slots.entries()) {
        const logged = rowWithEvents(rows[index]);
        if (logged.arm !== slot.arm || logged.task !== slot.task) throw Error('v9-slot-' + index);
        const row = await evaluate(plan, slot, model, program, { events: logged.events });
        if (!isDeepStrictEqual(row, logged)) throw Error('v9-trial-' + index);
        rebuilt.push(row);
      }
      checkBudget(rebuilt, plan);
      if (!isDeepStrictEqual(summarize(rebuilt, head.setup), footer)) throw Error('v9-summary');
      console.log('Replayed', id, rebuilt.length);
    } else if (head.backend === 'trace') {
      if (!record(head.plan) || !isDeepStrictEqual(head.plan, plan)) throw Error('v9-plan');
      if (
        typeof head.key !== 'string' ||
        !(traceKeys as readonly string[]).includes(head.key) ||
        typeof head.source !== 'string' ||
        plan.baselines[head.key] !== head.source ||
        typeof head.model !== 'string'
      )
        throw Error('v9-source');
      const baseline = readBaseline(head.source, head.model);
      if (
        baseline.digest !== head.sourceSha256 ||
        !isDeepStrictEqual(head.loops, baseline.head.loops)
      )
        throw Error('v9-baseline');
      if (rows.length !== slots.length) throw Error('v9-rows');
      const rebuilt: Observation[] = [];
      for (const [index, slot] of slots.entries()) {
        const logged = rowWithEvents(rows[index]);
        if (logged.arm !== slot.arm || logged.task !== slot.task) throw Error('v9-slot-' + index);
        const row = await evaluate(plan, slot, head.model, program, { events: logged.events });
        if (!isDeepStrictEqual(row, logged)) throw Error('v9-trial-' + index);
        const fresh = await evaluate(plan, slot, head.model, program, {
          complete: playback(baselineRow(baseline, slot.task)),
        });
        if (!isDeepStrictEqual(staticRow(fresh), staticRow(logged)))
          throw Error('v9-trace-' + index);
        rebuilt.push(row);
      }
      checkBudget(rebuilt, plan);
      if (!isDeepStrictEqual(summarize(rebuilt, head.setup), footer)) throw Error('v9-summary');
      console.log('Replayed', id, rebuilt.length);
    } else if (head.backend === 'api') {
      if (typeof head.model !== 'string' || !Object.hasOwn(plan.api, head.model))
        throw Error('v9-model');
      const runPlan = apiPlan(plan, head.model);
      if (
        head.source !== null ||
        head.sourceSha256 !== null ||
        !record(head.plan) ||
        !isDeepStrictEqual(head.plan, runPlan)
      )
        throw Error('v9-plan');
      if (rows.length !== plan.order.length) throw Error('v9-rows');
      const rebuilt: Observation[] = [];
      for (const [index, slot] of plan.order.entries()) {
        const logged = rowWithEvents(rows[index]);
        if (logged.arm !== slot.arm || logged.task !== slot.task) throw Error('v9-slot-' + index);
        const row = await evaluate(runPlan, slot, head.model, program, { events: logged.events });
        if (!isDeepStrictEqual(row, logged)) throw Error('v9-trial-' + index);
        rebuilt.push(row);
      }
      checkBudget(rebuilt, runPlan);
      if (!isDeepStrictEqual(summarize(rebuilt, head.setup), footer)) throw Error('v9-summary');
      console.log('Replayed', id, rebuilt.length);
    } else throw Error('v9-backend');
    if (readFileSync(path).compare(raw) !== 0) throw Error('v9-changed');
    return;
  }
  throw Error('use freeze, check, local RUN KEY PORT, api [MODEL], trace RUN KEY, or replay RUN');
}
await run();
