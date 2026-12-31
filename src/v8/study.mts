import { randomUUID } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { checkoutInfo, sha } from '../manifest.mts';
import { count } from '../bridge.mts';
import { checkPi } from '../api/plan.mts';
import { calibrate } from '../v6/setup.mts';
import { clients, core, locked, type Arm } from './design.mts';
import { cliVersions } from './clis.mts';
import { ompVersion } from './omp.mts';
import { trial, type Row } from './trial.mts';
import { dispatch } from './dispatch.mts';
import { provider, type Backend } from './provider.mts';

export function summarize(rows: Row[], arms: readonly Arm[], setupMs: number) {
  return arms.map((arm) => {
    const results = rows.filter((r) => r.arm === arm).map((r) => r.result);
    const sum = (f: (r: Row['result']) => number) => results.reduce((s, r) => s + f(r), 0);
    const setup = ['teohe6', 'v7Hybrid', 'teohe8'].includes(arm) ? setupMs : 0;
    const errors = sum((r) => Number(!!r.error));
    const passed = sum((r) => Number(r.pass));
    const tokens = results.some((r) => r.input === null || r.output === null)
      ? null
      : sum((r) => (r.input ?? 0) + (r.output ?? 0));
    const ms = setup + sum((r) => r.ms);
    return {
      arm,
      n: results.length,
      passed,
      errors,
      setup,
      ms,
      tokens,
      calls: sum((r) => r.calls),
      localPass: sum((r) => Number(r.pass && !r.calls)),
      hints: sum((r) => r.hintCount),
      msPerPass: passed && !errors ? ms / passed : null,
      tokensPerPass: passed && !errors && tokens !== null ? tokens / passed : null,
    };
  });
}

async function versions() {
  const found: Record<string, string> = {};
  for (const c of clients) found[c] = await (c === 'omp' ? ompVersion() : cliVersions[c]());
  return found;
}
function logName(id: string) {
  if (!/^v8-[a-f0-9-]{36}$/.test(id) || !lstatSync('logs').isDirectory()) throw Error('unsafe-log');
  return 'logs/' + id + '.jsonl';
}
const encode = (data: unknown) => JSON.stringify(data) + '\n';
function metrics(rows: Row[], shared: string[], setup: number) {
  return {
    kind: 'summary',
    core: summarize(rows, core, setup),
    matched: summarize(
      rows.filter((r) => shared.includes(r.task)),
      [...core, ...clients],
      setup,
    ),
  };
}
export async function live(endpoint: Backend, engine: unknown) {
  const plan = locked();
  checkPi(plan.pi);
  const git = checkoutInfo(process.cwd());
  const versionsUsed = await versions();
  const id = 'v8-' + randomUUID();
  mkdirSync('logs', { recursive: true });
  const path = logName(id);
  const start = performance.now();
  const program = calibrate().selected;
  const setup = Math.ceil(performance.now() - start);
  const header = {
    schema: 'TEOHE-v8-live-1',
    id,
    git,
    versions: versionsUsed,
    node: process.version,
    started: new Date().toISOString(),
    model: endpoint.model,
    engine,
    plan,
    program,
    setup,
    backend: endpoint.key ? 'api' : 'local',
    money: null,
  };
  writeFileSync(path, encode(header), { flag: 'wx', flush: true });
  const run = dispatch(plan, endpoint.model, provider(plan, endpoint));
  console.log(id, endpoint.model, plan.order.length, 'slots');
  const rows: Row[] = [];
  for (const slot of plan.order) {
    const row = await trial(plan, slot, program, { dispatch: run });
    rows.push(row);
    appendFileSync(path, encode(row), { flush: true });
    console.log(
      id,
      rows.length,
      slot.arm,
      slot.task,
      row.result.error ?? (row.result.pass ? 'pass' : 'fail'),
      row.result.calls,
    );
  }
  appendFileSync(path, encode(metrics(rows, plan.shared, setup)), { flush: true });
  writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
  return replay(id);
}

export async function verify(text: string, id: string) {
  const plan = locked();
  const [head, ...lines] = text
    .trimEnd()
    .split('\n')
    .map((s) => JSON.parse(s));
  const footer = lines.pop();
  const program = calibrate().selected;
  if (
    head.schema !== 'TEOHE-v8-live-1' ||
    head.id !== id ||
    head.program !== program ||
    !count(head.setup) ||
    !isDeepStrictEqual(head.plan, plan) ||
    lines.length !== plan.order.length ||
    head.node !== process.version ||
    !(head.backend === 'api'
      ? plan.models.includes(head.model)
      : head.backend === 'local' &&
        head.model === JSON.parse(readFileSync('data/profiles/qwen-coder.json', 'utf8')).model)
  )
    throw Error('v8-header');
  const rows: Row[] = [];
  for (const [i, slot] of plan.order.entries()) {
    const row = await trial(plan, slot, program, { events: lines[i].events });
    if (!isDeepStrictEqual(row, lines[i])) throw Error('v8-slot-' + i);
    rows.push(row);
  }
  const result = metrics(rows, plan.shared, head.setup);
  const calls = rows.reduce((n, r) => n + r.result.calls, 0);
  if (calls > plan.maxCallsPerModel || !isDeepStrictEqual(footer, result))
    throw Error('v8-summary');
  return { result, errors: rows.filter((r) => r.result.error).length, calls };
}
export async function replay(id: string) {
  const path = logName(id);
  if (!lstatSync(path).isFile() || !lstatSync(path + '.sha256').isFile()) throw Error('unsafe-log');
  const raw = readFileSync(path);
  if (sha(raw) !== readFileSync(path + '.sha256', 'utf8').trim()) throw Error('v8-checksum');
  const result = await verify(raw.toString('utf8'), id);
  console.log('Replayed', id, result.calls, 'calls', result.errors, 'errors');
  if (result.errors || !result.calls) process.exitCode = 2;
  return result;
}
