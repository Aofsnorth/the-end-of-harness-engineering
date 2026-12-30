import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { record, local, metadata, engineInfo } from './bridge.mts';
import { defaults } from './budget.mts';
import { run } from './controller.mts';
import { type Slot, design, schedule, pilot } from './design.mts';
import { makeManifest, evaluatorHash, requireProbe, sha } from './manifest.mts';
import { byId } from './problems.mts';
import { registry, usesPack } from './strategies.mts';

export type Row = Slot & Awaited<ReturnType<typeof run>>;
const same = (a: unknown, b: unknown, name: string) => {
  if (!isDeepStrictEqual(a, b)) throw Error('Mismatch: ' + name);
};
export async function verifyArchive(text: string) {
  const [first, ...lines] = text.trimEnd().split('\n');
  const meta: unknown = JSON.parse(first);
  if (
    !record(meta) ||
    meta.schema !== 'TEOHE-2' ||
    meta.source !== 'local-inference' ||
    meta.phase !== 'development'
  )
    throw Error('Unknown archive');
  const engine = engineInfo(meta.engine);
  requireProbe(engine);
  const slots = schedule(design(meta.design));
  same(meta.order, slots, 'order');
  same(meta.limits, defaults, 'budget');
  same(meta.evaluator, evaluatorHash(), 'evaluator');
  same(lines.length, slots.length, 'trial count');
  const rows: Row[] = [];
  for (const [i, slot] of slots.entries()) {
    const raw: unknown = JSON.parse(lines[i]);
    if (!record(raw) || !Array.isArray(raw.events)) throw Error('Bad trial schema');
    const trial = await run(byId(slot.task), registry[slot.arm], {
      events: raw.events,
      sol: usesPack(slot.arm),
    });
    const row = { ...slot, ...trial };
    same(raw, row, 'replay ' + i);
    rows.push(row);
  }
  return { engine, rows };
}
export async function readArchive(file: string) {
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  same(readFileSync(file + '.sha256', 'utf8').trim(), sha(text), 'checksum');
  return verifyArchive(text);
}

export async function live(args: string[]) {
  const [
    name = 'pilot-' + Date.now(),
    reps = '3',
    arms = pilot.arms.join(','),
    tasks = pilot.tasks.join(','),
    portText = '31804',
  ] = args;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name)) throw Error('Invalid trial name');
  const spec = design({
    arms: arms.split(','),
    tasks: tasks.split(','),
    repeats: Number(reps),
    seed: pilot.seed,
  });
  const port = Number(portText);
  const meta = makeManifest(await metadata(port), spec);
  mkdirSync('logs', { recursive: true });
  const file = join('logs', name + '.jsonl');
  writeFileSync(file, JSON.stringify(meta) + '\n', { flag: 'wx' });
  const provider = local(port);
  let failed = false;
  for (const slot of meta.order) {
    const trial = await run(byId(slot.task), registry[slot.arm], {
      provider,
      sol: usesPack(slot.arm),
    });
    appendFileSync(file, JSON.stringify({ ...slot, ...trial }) + '\n');
    const { ms, pass, calls, error } = trial.result;
    console.log(
      slot.rep,
      slot.task,
      slot.arm,
      error ?? (pass ? 'PASS' : 'FAIL'),
      ms + 'ms',
      calls + ' calls',
    );
    if (error) failed = true;
  }
  writeFileSync(file + '.sha256', sha(readFileSync(file)) + '\n', { flag: 'wx' });
  const { rows } = await readArchive(file);
  console.log('Verified', rows.length, file);
  if (failed) process.exitCode = 2;
}
