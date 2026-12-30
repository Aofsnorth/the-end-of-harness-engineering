import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { record } from '../bridge.mts';
import { baseManifest, fileHash, sha } from '../manifest.mts';
import { metadata, portable, validateEngine } from '../portable/adapter.mts';
import { design, frozen, path } from './protocol.mts';
import { runFresh, type FreshRow } from './trial.mts';
import { summarize } from './stats.mts';

const schema = 'TEOHE-fresh-1';
function profileFor(plan: ReturnType<typeof design>, key: unknown) {
  if (key !== 'lfm3' && key !== 'nanbeige') throw Error('Unexpected model key');
  return plan.profiles[key];
}
function checkMode(engine: Record<string, unknown>, key: string) {
  if (key === 'nanbeige' && engine.effectiveMode !== 'greedy_search')
    throw Error('Unexpected generation mode');
}
export async function verifyFresh(text: string) {
  const [line, ...lines] = text.trimEnd().split('\n');
  const head = JSON.parse(line);
  const plan = frozen();
  const profile = profileFor(plan, head.key);
  if (
    head.schema !== schema ||
    head.phase !== 'exploratory' ||
    head.source !== 'local-inference' ||
    head.plan !== fileHash(path) ||
    head.pi?.version !== '1.12.0' ||
    head.policy?.toolsExecuted !== 0 ||
    head.policy?.pack !== 'disabled' ||
    head.evaluator !== plan.evaluator ||
    !isDeepStrictEqual(head.limits, plan.limits) ||
    lines.length !== plan.order.length
  )
    throw Error('Unexpected fresh manifest or count');
  checkMode(validateEngine(head.engine, profile), head.key);
  const rows: FreshRow[] = [];
  for (const [i, slot] of plan.order.entries()) {
    const raw: unknown = JSON.parse(lines[i]);
    if (!record(raw) || !Array.isArray(raw.events)) throw Error('Missing trace');
    const row = await runFresh(slot, profile, { events: raw.events });
    if (!isDeepStrictEqual(row, raw)) throw Error('Fresh replay mismatch at ' + i);
    rows.push(row);
  }
  return { profile, rows, key: head.key as string, checksum: sha(text) };
}
export async function readFresh(file: string) {
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  if (sha(text) !== readFileSync(file + '.sha256', 'utf8').trim())
    throw Error('Fresh checksum mismatch');
  return verifyFresh(text);
}

export async function freshStudy(args: string[]) {
  const [command, key, id, portText] = args;
  if (command === 'freeze' && args.length === 1) {
    writeFileSync(path, JSON.stringify(design(), null, 2) + '\n', { flag: 'wx' });
    console.log(fileHash(path), path);
    return;
  }
  if (command === 'audit' && args.length === 2) {
    const { rows } = await readFresh(key);
    console.log(JSON.stringify(summarize(rows), null, 2));
    return;
  }
  if (command !== 'live' || args.length !== 4 || !/^[a-z0-9-]{1,60}$/.test(id))
    throw Error('fresh freeze | audit <path> | live <profile> <id> <port>');
  const file = 'logs/' + id + '.jsonl';
  if (existsSync(file) || existsSync(file + '.sha256')) throw Error('Duplicate experiment ID');
  const plan = frozen();
  const profile = profileFor(plan, key);
  const port = Number(portText);
  const engine = await metadata(port, profile);
  checkMode(engine, key);
  const manifest = baseManifest(engine);
  const header = {
    ...manifest,
    schema,
    key,
    phase: 'exploratory',
    plan: fileHash(path),
    limits: plan.limits,
    policy: { ...manifest.policy, pack: 'disabled' },
  };
  const provider = portable(port, profile);
  mkdirSync('logs', { recursive: true });
  writeFileSync(file, JSON.stringify(header) + '\n', { flag: 'wx' });
  for (const [i, slot] of plan.order.entries()) {
    const row = await runFresh(slot, profile, { provider });
    appendFileSync(file, JSON.stringify(row) + '\n');
    console.log(key, i + 1, '/', plan.order.length, row.result.error ?? 'OK');
  }
  writeFileSync(file + '.sha256', fileHash(file) + '\n', { flag: 'wx' });
  const { rows } = await readFresh(file);
  console.log('Verified', rows.length, file);
  if (rows.some((r) => r.result.error)) process.exitCode = 2;
}
