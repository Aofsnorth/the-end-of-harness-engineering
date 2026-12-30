import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { count, record } from '../bridge.mts';
import { baseManifest, fileHash, sha } from '../manifest.mts';
import { metadata, portable, validateEngine } from '../portable/adapter.mts';
import { design, frozen, identity, path } from './protocol.mts';
import { calibrate } from './setup.mts';
import { summarize } from './stats.mts';
import { trial, type V6Row } from './trial.mts';

const schema = 'TEOHE-v6-1';
function generation(key: string, engine: Record<string, unknown>) {
  if (key === 'nanbeige' && engine.effectiveMode !== 'greedy_search')
    throw Error('Expected greedy inference');
}
function manifest(raw: unknown) {
  if (!record(raw)) throw Error('Invalid header');
  const plan = frozen();
  const { key, profile, phase } = identity(raw.key, plan);
  if (
    raw.schema !== schema ||
    raw.source !== 'local-inference' ||
    raw.phase !== phase ||
    raw.plan !== fileHash(path) ||
    raw.evaluator !== plan.evaluator ||
    !isDeepStrictEqual(raw.limits, plan.limits) ||
    !record(raw.pi) ||
    raw.pi.version !== '1.12.0' ||
    !record(raw.policy) ||
    raw.policy.pack !== 'disabled' ||
    raw.policy.toolsExecuted !== 0 ||
    !record(raw.setup) ||
    !count(raw.setup.ms)
  )
    throw Error('Invalid V6 manifest');
  generation(key, validateEngine(raw.engine, profile));
  const policy = calibrate();
  if (!isDeepStrictEqual(raw.setup.policy, policy)) throw Error('Changed calibration');
  return { key, profile, phase, policy, setupMs: raw.setup.ms, plan };
}

export async function verify(text: string) {
  const [head, ...lines] = text.trimEnd().split('\n');
  const { plan, key, profile, policy, phase, setupMs } = manifest(JSON.parse(head));
  if (lines.length !== plan.order.length) throw Error('Incomplete V6 schedule');
  const rows: V6Row[] = [];
  for (const [i, slot] of plan.order.entries()) {
    const raw: unknown = JSON.parse(lines[i]);
    if (!record(raw) || !Array.isArray(raw.events)) throw Error('Missing events');
    const row = await trial(slot, profile, policy.selected, { events: raw.events });
    if (!isDeepStrictEqual(row, raw)) throw Error('V6 replay mismatch at ' + i);
    rows.push(row);
  }
  return {
    key,
    model: profile.model,
    revision: profile.revision,
    policy,
    phase,
    setupMs,
    rows,
    checksum: sha(text),
  };
}

export async function readV6(file: string) {
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  if (sha(text) !== readFileSync(file + '.sha256', 'utf8').trim())
    throw Error('V6 checksum mismatch');
  return verify(text);
}

export async function study(args: string[]) {
  const [mode, argument, id, portText] = args;
  if (mode === 'freeze' && args.length === 1) {
    writeFileSync(path, JSON.stringify(design(), null, 2) + '\n', { flag: 'wx' });
    console.log(fileHash(path), path);
    return;
  }
  if (mode === 'audit' && args.length === 2) {
    const { rows, setupMs, key, phase, policy } = await readV6(argument);
    console.log(
      JSON.stringify({ key, phase, setupMs, policy, ...summarize(rows, setupMs) }, null, 2),
    );
    return;
  }
  if (mode !== 'live' || args.length !== 4 || !/^[a-z0-9-]{1,60}$/.test(id))
    throw Error('v6 freeze | audit <file> | live <profile> <id> <port>');
  const file = 'logs/' + id + '.jsonl';
  if (existsSync(file) || existsSync(file + '.sha256')) throw Error('Duplicate run ID');
  const plan = frozen();
  const { key, profile, phase } = identity(argument, plan);
  const port = Number(portText);
  const engine = await metadata(port, profile);
  generation(key, engine);
  const base = baseManifest(engine);
  const start = performance.now();
  const policy = calibrate();
  const setup = { ms: Math.ceil(performance.now() - start), policy };
  const header = {
    ...base,
    schema,
    key,
    phase,
    plan: fileHash(path),
    setup,
    limits: plan.limits,
    policy: { ...base.policy, pack: 'disabled' },
  };
  const provider = portable(port, profile);
  mkdirSync('logs', { recursive: true });
  writeFileSync(file, JSON.stringify(header) + '\n', { flag: 'wx' });
  for (const [i, slot] of plan.order.entries()) {
    const row = await trial(slot, profile, policy.selected, { provider });
    appendFileSync(file, JSON.stringify(row) + '\n');
    console.log(key, i + 1, '/', plan.order.length, row.result.error ?? 'OK');
  }
  writeFileSync(file + '.sha256', fileHash(file) + '\n', { flag: 'wx' });
  const { rows } = await readV6(file);
  console.log('Verified', rows.length, file);
  if (rows.some((r) => r.result.error)) process.exitCode = 2;
}
