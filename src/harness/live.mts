import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { baseManifest, sha } from '../manifest.mts';
import { metadata, portable } from '../portable/adapter.mts';
import type { Completion } from '../bridge.mts';
import { cliNames, design, matrix, matrixPath, type Client } from './matrix.mts';
import { runSlot, readHarness } from './study.mts';
import { summarize } from './stats.mts';
import { localCli, type Runner } from './transport.mts';

export async function client(key: string) {
  if (!cliNames.some((v) => v === key)) throw Error('Unknown CLI');
  const mod = await import('./' + key + '.mts');
  return { run: mod[key] as Runner, version: mod[key + 'Version'] as () => Promise<string> };
}

export async function harness(args: string[]) {
  const [cmd, id, portText] = args;
  if (cmd === 'freeze' && args.length === 2) {
    const keys = id.split(',') as Client[];
    const versions: Record<string, string> = {};
    for (const key of keys) versions[key] = await (await client(key)).version();
    const plan = design(keys, versions);
    console.log(plan.versions);
    writeFileSync(matrixPath, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' });
    console.log(sha(readFileSync(matrixPath)), plan.order.length, 'trials');
    return;
  }
  const plan = matrix();
  if (cmd === 'audit' && args.length === 2) {
    const { rows } = await readHarness(id);
    console.log(JSON.stringify(summarize(rows, plan.methods), null, 2));
    return;
  }
  if (cmd !== 'live' || args.length !== 3 || !/^[a-z0-9-]{1,64}$/.test(id))
    throw Error('harness freeze <clients> | live <id> <port> | audit <file>');
  const path = 'logs/' + id + '.jsonl';
  if (existsSync(path) || existsSync(path + '.sha256')) throw Error('Duplicate experiment ID');
  const port = Number(portText);
  process.env.TEOHE_PI_JS = resolve(
    'live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js',
  );
  process.env.TEOHE_SOL_TS = resolve('.local/sol/src/sol-pi/index.ts');
  const engine = await metadata(port, plan.profile);
  if (engine.effectiveMode !== 'greedy_search') throw Error('Expected verified greedy');
  const manifest = baseManifest(engine);
  const clients = new Map<string, Runner>();
  const versions: Record<string, string> = {};
  for (const key of plan.clients) {
    const tool = await client(key);
    clients.set(key, tool.run);
    versions[key] = await tool.version();
    if (versions[key] !== plan.versions[key]) throw Error('Different CLI version for ' + key);
  }
  const header = {
    ...manifest,
    schema: 'TEOHE-harness-1',
    phase: 'exploratory',
    limits: plan.limits,
    plan,
    versions,
    policy: { ...manifest.policy, pack: 'disabled' },
  };
  mkdirSync('logs', { recursive: true });
  writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx' });
  const pi = portable(port, plan.profile);
  for (const [i, slot] of plan.order.entries()) {
    const run = clients.get(slot.method);
    let received: Completion | undefined;
    const provider = run
      ? localCli(port, plan.profile, run, (c) => {
          received = c;
        })
      : pi;
    const trial = await runSlot(slot, plan.profile, { provider, receipt: () => received });
    appendFileSync(path, JSON.stringify(trial) + '\n');
    console.log(i + 1, '/', plan.order.length, slot.method, trial.result.error ?? 'OK');
  }
  writeFileSync(path + '.sha256', sha(readFileSync(path)) + '\n', { flag: 'wx' });
  const { rows } = await readHarness(path);
  console.log('Verified', rows.length, path);
  if (rows.some((r) => r.result.error)) process.exitCode = 2;
}
