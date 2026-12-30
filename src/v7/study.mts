import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
  lstatSync,
  mkdirSync,
} from 'node:fs';
import { platform, release, cpus, totalmem } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { paths } from '../../pi.mts';
import { record, count } from '../bridge.mts';
import { checkoutInfo, sha, fileHash } from '../manifest.mts';
import { metadata, portable, validateEngine } from '../portable/adapter.mts';
import { calibrate } from '../v6/setup.mts';
import { propose, selectPolicy, policy, type Decision } from './policy.mts';
import { hints, namespace, planFor, profileFor, type Plan } from './protocol.mts';
import { PolicyStore } from './snapshots.mts';
import { observations, totals } from './summary.mts';
import { play, type Row } from './trial.mts';
import type { Link } from './traffic.mts';

export function logName(id: string) {
  if (!/^v7-[a-z0-9][a-z0-9-]{0,55}$/.test(id)) throw Error('Invalid V7 run identifier');
  const folder = lstatSync('logs', { throwIfNoEntry: false });
  if (folder && !folder.isDirectory()) throw Error('Unsafe log directory');
  return 'logs/' + id + '.jsonl';
}
function referencePi() {
  const path = 'data/v6/lfm3.jsonl';
  if (fileHash(path) !== JSON.parse(readFileSync('data/v6/index.json', 'utf8')).logs.lfm3)
    throw Error('Unexpected Pi reference');
  const { version, bundle } = JSON.parse(readFileSync(path, 'utf8').split('\n', 1)[0]).pi;
  return { version, bundle };
}
function encode(data: unknown) {
  return JSON.stringify(data) + '\n';
}

type Replay = { entries: unknown[]; summary: unknown };
async function execute(
  plan: Plan,
  key: string,
  id: string,
  identity: string,
  baseSetupMs: number,
  program: string,
  source: Link | Replay,
) {
  const live = 'port' in source ? source : undefined;
  const path = logName(id);
  const { config } = plan;
  const profile = profileFor(key, plan);
  const fragments = hints();
  const start = performance.now();
  const parent = policy({ initialChecks: config.options[0] });
  const store = live ? new PolicyStore('.local/v7/' + id, identity) : undefined;
  const root = store?.initialize(parent);
  let selectionTime = performance.now() - start;
  let candidate: typeof parent | undefined;
  let decision: Decision | undefined;
  const rows: Row[] = [];
  for (const [i, slot] of plan.order.entries()) {
    if (slot.phase === 'validation' && !candidate) {
      const t = performance.now();
      candidate = propose(parent, observations(rows, 'development', 'parent'), config.options);
      selectionTime += performance.now() - t;
    }
    if (slot.phase === 'evaluation' && !decision) {
      const t = performance.now();
      if (!candidate) throw Error('No proposal');
      decision = selectPolicy(
        parent,
        candidate,
        observations(rows, 'validation', 'parent'),
        observations(rows, 'validation', 'candidate'),
        config.thresholds,
      );
      if (store && root) {
        const current = store.commit(root.digest, decision);
        if (!isDeepStrictEqual(store.load(current.digest).policy, decision.selected))
          throw Error('Incorrect snapshot');
      }
      selectionTime += performance.now() - t;
    }
    const chosen =
      slot.arm === 'candidate' ? candidate : slot.arm === 'teohe7' ? decision?.selected : parent;
    if (!chosen) throw Error('Unresolved policy');
    const settings = { profile, program, hints: fragments, tools: config.tools, policy: chosen };
    let row: Row;
    if ('entries' in source) {
      const prior = source.entries[i];
      if (!record(prior) || !Array.isArray(prior.events)) throw Error('Incomplete trial ' + i);
      row = await play(slot, settings, { events: prior.events });
      if (!isDeepStrictEqual(row, prior)) throw Error('Invalid replay slot ' + i);
    } else {
      row = await play(slot, settings, source);
      appendFileSync(path, encode(row), { flush: true });
      console.log(
        id,
        i + 1,
        '/',
        plan.order.length,
        slot.phase,
        slot.arm,
        row.result.error ?? 'OK',
      );
    }
    rows.push(row);
  }
  if (!decision) throw Error('Missing validation');
  const elapsed =
    'entries' in source && record(source.summary)
      ? source.summary.selectionMs
      : Math.ceil(selectionTime);
  if (!count(elapsed)) throw Error('Invalid selection time');
  const groups = totals(config.arms, rows, baseSetupMs, elapsed);
  const summary = { kind: 'summary', decision, groups, selectionMs: elapsed };
  if ('entries' in source && !isDeepStrictEqual(source.summary, summary))
    throw Error('Changed policy or totals');
  return {
    summary,
    errors: rows.filter((r) => r.result.error).length,
    calls: rows.reduce((n, r) => n + r.result.calls, 0),
  };
}

export async function live(plan: Plan, key: string, id: string, port: number) {
  const path = logName(id);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw Error('Invalid port');
  if ([path, path + '.sha256', '.local/v7/' + id].some((p) => existsSync(p)))
    throw Error('Duplicate run');
  const profile = profileFor(key, plan);
  const engine = await metadata(port, profile);
  const identity = namespace(engine, plan);
  const { version, cli } = paths();
  const pi = { version, bundle: sha(readFileSync(cli)) };
  if (!isDeepStrictEqual(pi, referencePi())) throw Error('Pi differs from V6');
  const start = performance.now();
  const program = calibrate().selected;
  const baseSetupMs = Math.ceil(performance.now() - start);
  const header = {
    schema: 'TEOHE-v7-1',
    source: 'local-inference',
    started: new Date().toISOString(),
    id,
    key,
    plan,
    engine,
    identity,
    pi,
    program,
    baseSetupMs,
    node: process.version,
    git: checkoutInfo(process.cwd()),
    hardware: { system: platform(), release: release(), cpu: cpus()[0].model, ram: totalmem() },
    network: 'loopback',
    nativeTools: false,
    money: null,
    energy: null,
  };
  mkdirSync('logs', { recursive: true });
  writeFileSync(path, encode(header), { flag: 'wx', flush: true });
  const run = await execute(plan, key, id, identity, baseSetupMs, program, {
    provider: portable(port, profile),
    port,
  });
  appendFileSync(path, encode(run.summary), { flush: true });
  writeFileSync(path + '.sha256', fileHash(path) + '\n', { flag: 'wx', flush: true });
  if (run.errors || !run.calls) process.exitCode = 2;
}

export async function verify(text: string, id: string) {
  const [first, ...lines] = text.trimEnd().split('\n');
  const h: unknown = JSON.parse(first);
  if (
    !record(h) ||
    h.schema !== 'TEOHE-v7-1' ||
    h.source !== 'local-inference' ||
    id !== h.id ||
    !record(h.plan) ||
    typeof h.plan.file !== 'string' ||
    typeof h.key !== 'string' ||
    !count(h.baseSetupMs) ||
    !record(h.git) ||
    h.network !== 'loopback' ||
    h.nativeTools !== false ||
    !isDeepStrictEqual(h.pi, referencePi()) ||
    h.node !== process.version
  )
    throw Error('Invalid V7 header');
  const plan = planFor(h.plan.file);
  const engine = validateEngine(h.engine, profileFor(h.key, plan));
  const identity = namespace(engine, plan);
  const program = calibrate().selected;
  if (
    h.identity !== identity ||
    h.program !== program ||
    !isDeepStrictEqual(h.plan, plan) ||
    lines.length !== plan.order.length + 1
  )
    throw Error('Changed plan, identity or incomplete run');
  const entries: unknown[] = lines.map((s) => JSON.parse(s));
  const summary = entries.pop();
  return execute(plan, h.key, id, identity, h.baseSetupMs, program, { entries, summary });
}

export async function replay(id: string) {
  const path = logName(id);
  const text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  if (sha(text) !== readFileSync(path + '.sha256', 'utf8').trim())
    throw Error('V7 checksum mismatch');
  return verify(text, id);
}
