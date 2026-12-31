import { randomUUID } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { count } from '../src/bridge.mts';
import { checkoutInfo, sha } from '../src/manifest.mts';
import { calibrate } from '../src/v6/setup.mts';
import { gateway } from '../src/api/gateway.mts';
import { checkPi, plan, summarize } from '../src/api/plan.mts';
import { trial, type Row } from '../src/api/trial.mts';

const credential = process.env.NINEROUTER_KEY;
delete process.env.NINEROUTER_KEY;
const [mode, ref, ...rest] = process.argv.slice(2);
if (
  rest.length ||
  !((mode === 'live' && !ref) || (mode === 'replay' && ref && /^api-[a-f0-9-]{36}$/.test(ref)))
)
  throw Error('Use live or replay <api-run-id>');
const config = plan();
const schema = 'TEOHE-loopback-api-1';
const id = ref ?? 'api-' + randomUUID();
const path = 'logs/' + id + '.jsonl';
const encode = (obj: unknown) => JSON.stringify(obj) + '\n';
mkdirSync('logs', { recursive: true });
if (!lstatSync('logs').isDirectory()) throw Error('unsafe-logs');
function append(row: unknown) {
  appendFileSync(path, encode(row), { flush: true });
}

async function live() {
  if (!credential || credential.length < 8) throw Error('Set NINEROUTER_KEY for this invocation');
  checkPi(config.pi);
  const git = checkoutInfo(process.cwd());
  const start = performance.now();
  const program = calibrate().selected;
  const setupMs = Math.ceil(performance.now() - start);
  const header = {
    schema,
    id,
    git,
    started: new Date().toISOString(),
    config,
    program,
    setupMs,
    backend: 'loopback-chat-completions',
    tokenizerPreflight: false,
    monetaryCost: null,
  };
  writeFileSync(path, encode(header), { flag: 'wx', flush: true });
  console.log(id, config.model, config.order.length, 'slots');
  const ask = gateway(config, credential, config.maxCalls);
  const rows: Row[] = [];
  for (const slot of config.order) {
    try {
      const row = await trial(slot, program, config.maxOutput, { ask });
      rows.push(row);
      append(row);
      console.log(rows.length, slot.arm, slot.task, row.result.pass, row.result.calls, 'calls');
    } catch (e) {
      const reason =
        e instanceof Error && /^[a-z0-9-]{1,50}$/.test(e.message) ? e.message : 'trial-failed';
      append({ kind: 'incomplete', slot, reason });
      throw Error('Incomplete pilot ' + reason);
    }
  }
  append({ kind: 'summary', groups: summarize(rows, setupMs) });
  writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
}
async function replay() {
  const raw = readFileSync(path);
  if (sha(raw) !== readFileSync(path + '.sha256', 'utf8').trim()) throw Error('log-checksum');
  const [head, ...lines] = raw
    .toString('utf8')
    .trimEnd()
    .split('\n')
    .map((s) => JSON.parse(s));
  const footer = lines.pop();
  const program = calibrate().selected;
  if (
    head.schema !== schema ||
    head.id !== id ||
    head.program !== program ||
    !count(head.setupMs) ||
    !isDeepStrictEqual(head.config, config) ||
    lines.length !== config.order.length
  )
    throw Error('plan-mismatch');
  const rows: Row[] = [];
  for (const [i, slot] of config.order.entries()) {
    const row = await trial(slot, program, config.maxOutput, { events: lines[i].events });
    if (!isDeepStrictEqual(row, lines[i])) throw Error('replay-slot-' + i);
    rows.push(row);
  }
  const groups = summarize(rows, head.setupMs);
  const calls = groups.reduce((n, r) => n + r.calls, 0);
  if (!calls || calls > config.maxCalls || !isDeepStrictEqual(footer, { kind: 'summary', groups }))
    throw Error('invalid-summary');
  console.table(groups);
  console.log('Verified', path, sha(raw));
}
if (mode === 'live') await live();
await replay();
