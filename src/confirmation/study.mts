import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { engineInfo, local, metadata, record } from '../bridge.mts';
import { baseManifest, requireProbe, sha } from '../manifest.mts';
import type { Row } from '../study.mts';
import { protocol } from './protocol.mts';
import { confirmTrial } from './runner.mts';

const lockPath = 'data/confirmation-plan.json';
function frozen() {
  const plan = protocol();
  if (!isDeepStrictEqual(plan, JSON.parse(readFileSync(lockPath, 'utf8'))))
    throw Error('Confirmation protocol changed');
  return plan;
}
export async function verifyConfirmation(text: string) {
  const [line, ...rows] = text.trimEnd().split('\n');
  const meta: unknown = JSON.parse(line);
  const plan = frozen();
  if (
    !record(meta) ||
    meta.source !== 'local-inference' ||
    rows.length !== plan.order.length ||
    !record(meta.pi) ||
    meta.pi.version !== '1.12.0' ||
    !record(meta.policy) ||
    meta.policy.pack !== 'disabled' ||
    !Object.entries(plan).every(([key, value]) => isDeepStrictEqual(meta[key], value))
  )
    throw Error('Confirmation manifest or trial count');
  const engine = engineInfo(meta.engine);
  requireProbe(engine);
  const verified: Row[] = [];
  for (const [i, slot] of plan.order.entries()) {
    const raw: unknown = JSON.parse(rows[i]);
    if (!record(raw) || !Array.isArray(raw.events)) throw Error('Confirmation events missing');
    const trial = await confirmTrial(slot, { events: raw.events });
    if (!isDeepStrictEqual(raw, trial)) throw Error('Confirmation replay mismatch ' + i);
    verified.push(trial);
  }
  return { engine, rows: verified };
}
export function readConfirmation(file: string) {
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  if (readFileSync(file + '.sha256', 'utf8').trim() !== sha(text))
    throw Error('Confirmation checksum');
  return verifyConfirmation(text);
}

export async function confirm(args: string[]) {
  const [command, name, portText] = args;
  if (command === 'freeze' && args.length === 1) {
    const content = JSON.stringify(protocol(), null, 2) + '\n';
    writeFileSync(lockPath, content, { flag: 'wx' });
    console.log(sha(content), lockPath);
    return;
  }
  if (command === 'audit' && args.length === 2) {
    const { rows } = await readConfirmation(name);
    console.log('Confirmation replay OK', rows.length);
    return;
  }
  if (command !== 'live' || args.length !== 3 || !/^[a-z0-9-]{1,64}$/.test(name))
    throw Error('confirm freeze | audit <file> | live <name> <port>');
  const plan = frozen(),
    port = Number(portText);
  const meta = baseManifest(await metadata(port));
  const header = { ...meta, ...plan, policy: { ...meta.policy, pack: 'disabled' } };
  mkdirSync('logs', { recursive: true });
  const path = 'logs/' + name + '.jsonl';
  writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx' });
  const provider = local(port);
  for (const [i, slot] of plan.order.entries()) {
    const row = await confirmTrial(slot, { provider });
    appendFileSync(path, JSON.stringify(row) + '\n');
    console.log('Recorded', i + 1, '/', plan.order.length, row.result.error ?? 'OK');
  }
  writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
  const { rows } = await readConfirmation(path);
  console.log('Verified', rows.length, path);
  if (rows.some((row) => row.result.error)) process.exitCode = 2;
}
