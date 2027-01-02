import { appendFileSync, readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { checkoutInfo, fileHash, sha } from '../src/manifest.mts';
import { count } from '../src/bridge.mts';
import { calibrate } from '../src/v6/setup.mts';
import { completion, design, profile, protocol, validateRuntime } from '../src/dory.mts';
import { locked, summarize } from '../src/v9/study.mts';
import { evaluate, type Observation } from '../src/v9/strategy.mts';

const [mode, id, port, ...rest] = process.argv.slice(2);
const encode = (v: unknown) => JSON.stringify(v) + '\n';
const schema = 'TEOHE-v9-dory-1';
const lock = 'data/v9/dory.sha256';
const plan = locked();
const dory = design();
const slots = plan.order.filter((s) => s.arm === 'teohe9');
const archive = JSON.parse(readFileSync('metadata/dory-sha256.json', 'utf8'));
const base = protocol(dory);
if (
  archive.protocol !== base ||
  slots.length !== 8 ||
  dory.maxOutput !== plan.maxOutput ||
  !isDeepStrictEqual(plan.limits, dory.limits)
)
  throw Error('protocol-mismatch');
const hash = sha(
  JSON.stringify({
    schema,
    v9: sha(JSON.stringify(plan)),
    dory: base,
    baseline: fileHash('metadata/dory-sha256.json'),
    runner: fileHash('scripts/v9-dory.mts'),
    launcher: fileHash('scripts/run_v9_dory.py'),
    server: fileHash('scripts/run_dory.py'),
  }),
);

function read(id: string) {
  if (!/^(?:dory|v9)-[a-f0-9-]{36}$/.test(id)) throw Error('invalid-id');
  const path = 'logs/' + id + '.jsonl';
  if (!lstatSync(path).isFile() || !lstatSync(path + '.sha256').isFile()) throw Error('unsafe-log');
  const raw = readFileSync(path);
  const digest = sha(raw);
  if (digest !== readFileSync(path + '.sha256', 'utf8').trim()) throw Error('checksum');
  const [head, ...rows] = raw
    .toString('utf8')
    .trimEnd()
    .split('\n')
    .map((x) => JSON.parse(x));
  return { digest, head, footer: rows.pop(), rows };
}

function provenance(runtime: Record<string, unknown>, loops: number) {
  validateRuntime(runtime, loops);
  const key = 'dory' + loops;
  const source = plan.baselines[key];
  const { head, digest } = read(source);
  const pinned = archive.runs.find((item: { id: string }) => item.id === source);
  if (
    !pinned ||
    pinned.sha256 !== digest ||
    pinned.loops !== loops ||
    head.id !== source ||
    head.protocol !== base ||
    head.model !== profile.model ||
    head.loops !== loops ||
    runtime.device === 'cpu' ||
    !['binary', 'args', 'device', 'offloaded', 'weights', 'cache', 'layers'].every((field) =>
      isDeepStrictEqual(head.runtime[field], runtime[field]),
    )
  )
    throw Error('wrong-dory-baseline');
  return { key, source, sourceSha256: digest, loops };
}

async function run() {
  if (rest.length) throw Error('unexpected-arguments');
  if (mode === 'freeze' && !id) {
    writeFileSync(lock, hash + '\n', { flag: 'wx' });
    console.log(hash);
    return;
  }
  if (readFileSync(lock, 'utf8').trim() !== hash) throw Error('changed-v9-dory');
  if (mode === 'check' && !id) {
    console.log(hash);
    return;
  }
  if (!/^v9-[a-f0-9-]{36}$/.test(id) || !lstatSync('logs').isDirectory()) throw Error('invalid-id');
  const path = 'logs/' + id + '.jsonl';
  const start = performance.now();
  const program = calibrate().selected;
  const setup = Math.ceil(performance.now() - start);
  const model = profile.model;
  const common = {
    schema,
    id,
    protocol: hash,
    node: process.version,
    backend: 'local',
    model,
    program,
    maxOutput: plan.maxOutput,
  };
  if (mode === 'live' && port) {
    const runtime = JSON.parse(readFileSync(0, 'utf8'));
    const meta = provenance(runtime, runtime.loops);
    const head = {
      ...common,
      ...meta,
      runtime,
      setup,
      git: checkoutInfo(process.cwd()),
      started: new Date().toISOString(),
    };
    const complete = completion(
      {
        ...dory,
        maxCallsPerModel: plan.maxCallsPerModel,
        maxTokensPerModel: plan.maxTokensPerModel,
      },
      Number(port),
    );
    writeFileSync(path, encode(head), { flag: 'wx', flush: true });
    const rows: Observation[] = [];
    for (const slot of slots) {
      const row = await evaluate(plan, slot, model, program, { complete });
      appendFileSync(path, encode(row), { flush: true });
      rows.push(row);
      console.log(
        id,
        meta.loops,
        rows.length,
        slot.task,
        row.result.error ?? (row.result.pass ? 'pass' : 'fail'),
        row.result.calls,
      );
    }
    appendFileSync(path, encode(summarize(rows, setup)), { flush: true });
    writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
  } else if (mode !== 'replay' || port)
    throw Error('use check, freeze, replay ID or run_v9_dory.py');
  const { head, rows, footer } = read(id);
  const expected = { ...common, ...provenance(head.runtime, head.loops) };
  if (
    !Object.entries(expected).every(([k, v]) => isDeepStrictEqual(head[k], v)) ||
    !count(head.setup) ||
    rows.length !== slots.length
  )
    throw Error('v9-dory-header');
  const checked: Observation[] = [];
  for (const [i, slot] of slots.entries()) {
    const row = await evaluate(plan, slot, model, program, { events: rows[i].events });
    if (!isDeepStrictEqual(row, rows[i])) throw Error('v9-dory-trial-' + i);
    checked.push(row);
  }
  if (!isDeepStrictEqual(summarize(checked, head.setup), footer)) throw Error('v9-dory-footer');
  console.log('Replayed', id, slots.length);
  if (mode === 'live' && checked.some((r) => r.result.error)) process.exitCode = 2;
}
await run();
