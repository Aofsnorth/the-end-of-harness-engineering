import { mkdirSync, appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { baseManifest, sha } from '../manifest.mts';
import { record } from '../bridge.mts';
import { metadata, portable, validateEngine } from '../portable/adapter.mts';
import { frozen, plan, planFile, primary, profileFor } from './protocol.mts';
import { play, type Row } from './trial.mts';

const schema = 'TEOHE-transfer-1';
export async function verify(text: string) {
  const [first, ...lines] = text.trimEnd().split('\n');
  const head: unknown = JSON.parse(first);
  const protocol = frozen();
  if (
    !record(head) ||
    head.schema !== schema ||
    head.source !== 'local-inference' ||
    typeof head.key !== 'string' ||
    !record(head.pi) ||
    head.pi.version !== '1.12.0' ||
    head.phase !== (primary.includes(head.key) ? 'transfer' : 'exploratory') ||
    !isDeepStrictEqual(head.limits, protocol.limits) ||
    head.evaluator !== protocol.evaluator ||
    !isDeepStrictEqual(head.protocol, protocol) ||
    lines.length !== protocol.order.length
  )
    throw Error('Invalid transfer manifest or count');
  const profile = profileFor(head.key);
  validateEngine(head.engine, profile);
  const rows: Row[] = [];
  for (const [i, slot] of protocol.order.entries()) {
    const raw: unknown = JSON.parse(lines[i]);
    if (!record(raw) || !Array.isArray(raw.events)) throw Error('Missing transfer trace');
    const result = await play(slot, profile, { events: raw.events });
    if (!isDeepStrictEqual(raw, result)) throw Error('Transfer replay mismatch ' + i);
    rows.push(result);
  }
  return { key: head.key, model: profile.model, revision: profile.revision, rows };
}
export function readTransfer(path: string) {
  const text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  if (sha(text) !== readFileSync(path + '.sha256', 'utf8').trim())
    throw Error('Transfer checksum mismatch');
  return verify(text);
}
export async function transferStudy(args: string[]) {
  const [command, key, name, portText] = args;
  if (command === 'freeze' && args.length === 1) {
    const contents = JSON.stringify(plan(), null, 2) + '\n';
    writeFileSync(planFile, contents, { flag: 'wx' });
    console.log(sha(contents), planFile);
    return;
  }
  if (command === 'audit' && args.length === 2) {
    const { model, rows } = await readTransfer(key);
    const { analyzeTransfer } = await import('./stats.mts');
    console.log(model, JSON.stringify(analyzeTransfer(rows), null, 2));
    return;
  }
  if (command !== 'live' || args.length !== 4 || !/^[a-z0-9-]{1,64}$/.test(name))
    throw Error('transfer freeze | audit <file> | live <profile> <name> <port>');
  const protocol = frozen(),
    profile = profileFor(key),
    port = Number(portText);
  const manifest = baseManifest(await metadata(port, profile));
  const header = {
    ...manifest,
    schema,
    phase: primary.includes(key) ? 'transfer' : 'exploratory',
    key,
    protocol,
    limits: protocol.limits,
    policy: { ...manifest.policy, pack: 'disabled' },
  };
  const provider = portable(port, profile);
  const path = 'logs/' + name + '.jsonl';
  mkdirSync('logs', { recursive: true });
  writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx' });
  for (const [i, slot] of protocol.order.entries()) {
    const row = await play(slot, profile, { provider });
    appendFileSync(path, JSON.stringify(row) + '\n');
    console.log(key, i + 1, '/', protocol.order.length, row.result.error ?? 'OK');
  }
  writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
  const { rows } = await readTransfer(path);
  console.log('Verified', rows.length, path);
  if (rows.some((r) => r.result.error)) process.exitCode = 2;
}
