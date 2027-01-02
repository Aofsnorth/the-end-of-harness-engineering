import { appendFileSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { address } from '../pi.mts';
import { checkPi } from '../src/api/plan.mts';
import { count, record } from '../src/bridge.mts';
import { checkoutInfo, fileHash, sha } from '../src/manifest.mts';
import { calibrate } from '../src/v6/setup.mts';
import { cliVersions } from '../src/v8/clis.mts';
import { clients, core, locked } from '../src/v8/design.mts';
import { dispatch } from '../src/v8/dispatch.mts';
import { ompVersion } from '../src/v8/omp.mts';
import { provider } from '../src/v8/provider.mts';
import { summarize } from '../src/v8/study.mts';
import { trial, type Row } from '../src/v8/trial.mts';

const configPath = 'data/v8/gpu.json';
const lock = 'data/v8/gpu.sha256';
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const cfg = json(configPath);
const keys = ['lfm3', 'nanbeige'];
const base = locked();
const sources = { ...base.sources };
const files = [
  configPath,
  'scripts/v8-gpu.mts',
  'live/v8_gpu.py',
  'live/v7.py',
  'live/v7_server.py',
  'live/v7_http.py',
  'live/portable_runtime.py',
  'live/portable_serve.py',
  'live/nanbeige_runtime.py',
  'live/requirements-win.txt',
  'live/requirements-nanbeige-win.txt',
  'data/harness-plan.json',
  ...['claude', 'opencode', 'deepseek', 'minimax', 'wire'].map((x) => 'src/harness/' + x + '.mts'),
];
const profiles = keys.map((k) => {
  const path = 'data/profiles/' + k + '.json';
  files.push(path);
  const p = json(path);
  if (!isDeepStrictEqual(p, json('data/v6/plan.json').profiles[k])) throw Error('changed-profile');
  return p;
});
for (const f of files) sources[f] = fileHash(f);
const { schema, maxCallsPerModel, maxTokensPerModel } = cfg;
if (
  schema !== 'TEOHE-v8-gpu-1' ||
  !isDeepStrictEqual(cfg.profiles, keys) ||
  cfg.device !== 'cuda:0' ||
  maxCallsPerModel !== base.limits.calls * base.order.length ||
  maxTokensPerModel !== maxCallsPerModel * base.limits.context
)
  throw Error('gpu-plan');
const plan = {
  ...base,
  models: profiles.map((p) => p.model),
  sources,
  maxCallsPerModel,
  maxTokensPerModel,
};
const protocol = sha(JSON.stringify(plan));
const encode = (value: unknown) => JSON.stringify(value) + '\n';

function validate(key: string, engine: unknown) {
  const profile = profiles[keys.indexOf(key)];
  if (
    !profile ||
    !record(engine) ||
    !Object.keys(profile).every((k) => isDeepStrictEqual(profile[k], engine[k])) ||
    engine.device !== cfg.device ||
    engine.toolExecution !== false ||
    engine.concurrency !== 1 ||
    engine.effectiveMode !== 'greedy_search' ||
    engine.repetitionPenalty !== 1 ||
    !record(engine.probe) ||
    engine.probe.valid !== true ||
    engine.probe.execution !== false ||
    typeof engine.templateSha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(engine.templateSha256) ||
    engine.format !== (profile.format ?? 'safetensors BF16') ||
    (key === 'nanbeige' && (!count(engine.linear4bit) || engine.linear4bit === 0))
  )
    throw Error('gpu-engine');
  return profile.model as string;
}

function summary(rows: Row[], setup: number) {
  return {
    kind: 'summary',
    core: summarize(rows, core, setup),
    matched: summarize(
      rows.filter((r) => plan.shared.includes(r.task)),
      [...core, ...clients],
      setup,
    ),
  };
}
const [mode, id, key, port, ...rest] = process.argv.slice(2);
if (rest.length) throw Error('extra-arguments');

async function run() {
  if (mode === 'freeze' && !id) {
    writeFileSync(lock, protocol + '\n', { flag: 'wx' });
    console.log(protocol);
    return;
  }
  if (readFileSync(lock, 'utf8').trim() !== protocol) throw Error('changed-gpu-plan');
  if (mode === 'check' && !id) {
    console.log(protocol);
    return;
  }
  if (!/^v8gpu-[a-f0-9-]{36}$/.test(id)) throw Error('gpu-id');
  mkdirSync('logs', { recursive: true });
  if (!lstatSync('logs').isDirectory()) throw Error('unsafe-logs');
  const path = 'logs/' + id + '.jsonl';
  const rows: Row[] = [];
  if (mode === 'live' && keys.includes(key) && port) {
    checkPi(plan.pi);
    const res = await fetch(address(Number(port)) + '/meta', {
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!res.ok) throw Error('gpu-meta');
    const engine: unknown = await res.json();
    const model = validate(key, engine);
    const versions: Record<string, string> = {};
    for (const c of clients) versions[c] = await (c === 'omp' ? ompVersion() : cliVersions[c]());
    const start = performance.now();
    const program = calibrate().selected;
    const setup = Math.ceil(performance.now() - start);
    const head = {
      schema,
      id,
      key,
      protocol,
      git: checkoutInfo(process.cwd()),
      versions,
      node: process.version,
      started: new Date().toISOString(),
      backend: 'local',
      model,
      engine,
      plan,
      program,
      setup,
    };
    const send = dispatch(plan, model, provider(plan, { model, port: Number(port) }));
    writeFileSync(path, encode(head), { flag: 'wx', flush: true });
    for (const slot of plan.order) {
      const row = await trial(plan, slot, program, { dispatch: send });
      rows.push(row);
      appendFileSync(path, encode(row), { flush: true });
      console.log(
        key,
        rows.length,
        slot.arm,
        slot.task,
        row.result.error ?? (row.result.pass ? 'pass' : 'fail'),
        row.result.calls,
      );
    }
    appendFileSync(path, encode(summary(rows, setup)), { flush: true });
    writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
    return;
  }
  if (mode !== 'replay' || key || port) throw Error('use check, replay ID, or live/v8_gpu.py');
  if (!lstatSync(path).isFile() || !lstatSync(path + '.sha256').isFile()) throw Error('unsafe-log');
  const raw = readFileSync(path);
  if (sha(raw) !== readFileSync(path + '.sha256', 'utf8').trim()) throw Error('checksum');
  const [head, ...lines] = raw
    .toString('utf8')
    .trimEnd()
    .split('\n')
    .map((s) => JSON.parse(s));
  const footer = lines.pop();
  const program = calibrate().selected;
  if (
    head.id !== id ||
    head.schema !== schema ||
    head.protocol !== protocol ||
    head.backend !== 'local' ||
    head.node !== process.version ||
    head.model !== validate(head.key, head.engine) ||
    head.program !== program ||
    !count(head.setup) ||
    !isDeepStrictEqual(head.plan, plan) ||
    lines.length !== plan.order.length
  )
    throw Error('gpu-header');
  for (const [i, slot] of plan.order.entries()) {
    const row = await trial(plan, slot, program, { events: lines[i].events });
    if (!isDeepStrictEqual(row, lines[i])) throw Error('gpu-trial-' + i);
    rows.push(row);
  }
  if (!isDeepStrictEqual(summary(rows, head.setup), footer)) throw Error('gpu-summary');
  console.log('Replayed', id, rows.length);
}
await run();
