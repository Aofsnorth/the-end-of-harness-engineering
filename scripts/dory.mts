import { appendFileSync, readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { checkoutInfo, sha } from '../src/manifest.mts';
import { count } from '../src/bridge.mts';
import { checkPi } from '../src/api/plan.mts';
import { calibrate } from '../src/v6/setup.mts';
import { clients } from '../src/v8/design.mts';
import { cliVersions } from '../src/v8/clis.mts';
import { ompVersion } from '../src/v8/omp.mts';
import { trial, type Row } from '../src/v8/trial.mts';
import { dispatch } from '../src/v8/dispatch.mts';
import {
  design,
  protocol,
  digestPath,
  profile,
  totals,
  completion,
  validateRuntime,
} from '../src/dory.mts';

const [mode, id, arg, ...rest] = process.argv.slice(2);
const plan = design();
const encode = (value: unknown) => JSON.stringify(value) + '\n';
const schema = profile.schema;

async function run() {
  if (rest.length) throw Error('unexpected-arguments');
  if (mode === 'freeze' && !id) {
    const hash = sha(JSON.stringify(plan));
    writeFileSync(digestPath, hash + '\n', { flag: 'wx' });
    console.log(hash);
    return;
  }
  const hash = protocol(plan);
  if (mode === 'check' && !id) {
    console.log(hash);
    return;
  }
  if (!/^dory-[a-f0-9-]{36}$/.test(id) || !lstatSync('logs').isDirectory()) throw Error('dory-id');
  const path = 'logs/' + id + '.jsonl';
  const start = performance.now();
  const program = calibrate().selected;
  const setup = Math.ceil(performance.now() - start);
  const rows: Row[] = [];
  if (mode === 'live' && arg) {
    const runtime = JSON.parse(readFileSync(0, 'utf8'));
    const loops = runtime.loops;
    validateRuntime(runtime, loops);
    checkPi(plan.pi);
    const versions: Record<string, string> = {};
    for (const c of clients) versions[c] = await (c === 'omp' ? ompVersion() : cliVersions[c]());
    const model = profile.model;
    const send = dispatch(plan, model, completion(plan, Number(arg)));
    const header = {
      schema,
      id,
      protocol: hash,
      git: checkoutInfo(process.cwd()),
      node: process.version,
      started: new Date().toISOString(),
      backend: 'local',
      model,
      loops,
      runtime,
      versions,
      plan,
      program,
      setup,
    };
    writeFileSync(path, encode(header), { flag: 'wx', flush: true });
    for (const slot of plan.order) {
      const row = await trial(plan, slot, program, { dispatch: send });
      appendFileSync(path, encode(row), { flush: true });
      rows.push(row);
      console.log(
        id,
        loops,
        rows.length,
        slot.arm,
        slot.task,
        row.result.error ?? (row.result.pass ? 'pass' : 'fail'),
        row.result.calls,
      );
    }
    appendFileSync(path, encode(totals(rows, plan, setup)), { flush: true });
    writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
    return;
  }
  if (mode !== 'replay' || arg) throw Error('use check, freeze, replay ID or run_dory.py');
  if (!lstatSync(path).isFile() || !lstatSync(path + '.sha256').isFile()) throw Error('unsafe-log');
  const raw = readFileSync(path);
  if (sha(raw) !== readFileSync(path + '.sha256', 'utf8').trim()) throw Error('dory-checksum');
  const [head, ...lines] = raw
    .toString('utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
  const footer = lines.pop();
  validateRuntime(head.runtime, head.loops);
  if (
    head.id !== id ||
    head.schema !== schema ||
    head.node !== process.version ||
    head.program !== program ||
    !count(head.setup) ||
    head.protocol !== hash ||
    head.backend !== 'local' ||
    head.model !== profile.model ||
    !isDeepStrictEqual(head.plan, plan) ||
    lines.length !== plan.order.length
  )
    throw Error('dory-header');
  for (const [i, slot] of plan.order.entries()) {
    const row = await trial(plan, slot, program, { events: lines[i].events });
    if (!isDeepStrictEqual(row, lines[i])) throw Error('dory-slot-' + i);
    rows.push(row);
  }
  if (!isDeepStrictEqual(totals(rows, plan, head.setup), footer)) throw Error('dory-totals');
  console.log('Replayed', id, rows.length);
}
await run();
