import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { checkoutInfo, sha, fileHash } from '../src/manifest.mts';
import { metadata, portable } from '../src/portable/adapter.mts';
import { planCpu, replayCpu, validateCpuEngine } from '../src/reproduction/cpu.mts';
import { calibrate } from '../src/v6/setup.mts';
import { trial } from '../src/v6/trial.mts';
import { paths } from '../pi.mts';

const [id, port] = process.argv.slice(2);
if (!/^cpu-[a-z0-9-]{1,56}$/.test(id) || !port || process.argv.length !== 4)
  throw Error('Expected CPU run ID and loopback port, or audit');
const file = 'logs/' + id + '.jsonl';
if (port === 'audit') {
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  if (sha(text) !== readFileSync(file + '.sha256', 'utf8').trim())
    throw Error('CPU checksum mismatch');
  console.log(JSON.stringify(await replayCpu(text, id)));
} else {
  if (existsSync(file) || existsSync(file + '.sha256')) throw Error('Duplicate CPU trial ID');
  const plan = planCpu();
  const engine = validateCpuEngine(await metadata(Number(port), plan.profile), plan);
  const { cli, version } = paths();
  const pi = { bundle: sha(readFileSync(cli)), version };
  const provider = portable(Number(port), plan.profile);
  const start = performance.now();
  const policy = calibrate();
  const setupMs = Math.ceil(performance.now() - start);
  const header = {
    id,
    source: 'local-inference',
    git: checkoutInfo(process.cwd()),
    started: new Date().toISOString(),
    plan,
    engine,
    pi,
    node: process.version,
    os: process.platform,
    setupMs,
    policy,
  };
  mkdirSync('logs', { recursive: true });
  writeFileSync(file, JSON.stringify(header) + '\n', { flag: 'wx' });
  for (const [i, slot] of plan.order.entries()) {
    const row = await trial(slot, plan.profile, policy.selected, { provider });
    appendFileSync(file, JSON.stringify(row) + '\n');
    console.log(id, i + 1, '/', plan.order.length, slot.arm, slot.task, row.result.error ?? 'OK');
  }
  writeFileSync(file + '.sha256', fileHash(file) + '\n', { flag: 'wx' });
}
