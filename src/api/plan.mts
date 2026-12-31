import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { paths } from '../../pi.mts';
import { count, record } from '../bridge.mts';
import { fileHash, sha } from '../manifest.mts';
import { limits } from '../transfer/trial.mts';
import { planFor } from '../v7/protocol.mts';
import { arms, type Slot, type Row } from './trial.mts';

const configPath = 'data/api/pilot.json';
export function plan() {
  const base = planFor('data/v7/pilot.json');
  const config: unknown = JSON.parse(readFileSync(configPath, 'utf8'));
  if (
    !record(config) ||
    config.schema !== 'TEOHE-api-pilot-1' ||
    typeof config.model !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.\/-]{0,100}$/.test(config.model) ||
    !count(config.port) ||
    config.port < 1 ||
    config.port > 65535 ||
    !count(config.maxOutput) ||
    config.maxOutput < 1 ||
    config.maxOutput > limits.context ||
    !count(config.maxCalls) ||
    config.maxCalls < 1 ||
    config.temperature !== 0 ||
    !Array.isArray(config.taskIds) ||
    !config.taskIds.length ||
    new Set(config.taskIds).size !== config.taskIds.length ||
    !config.taskIds.every((id) => base.config.tasks.includes(id)) ||
    JSON.stringify(config.arms) !== JSON.stringify(arms)
  )
    throw Error('invalid-api-config');
  const tasks = config.taskIds as string[];
  const order: Slot[] = [];
  for (const slot of base.order) {
    const arm = arms.find((x) => x === slot.arm);
    if (arm && slot.phase === 'evaluation' && tasks.includes(slot.task))
      order.push({ arm, task: slot.task });
  }
  if (order.length !== tasks.length * arms.length) throw Error('unpaired-schedule');
  const { model, port, maxOutput, temperature, maxCalls } = config;
  const files = [
    configPath,
    'src/api/gateway.mts',
    'src/api/plan.mts',
    'src/api/trial.mts',
    'scripts/api-pilot.mts',
    'data/v7/pilot.plan.json',
  ];
  const sources = Object.fromEntries(files.map((f) => [f, fileHash(f)]));
  const stamp = JSON.parse(readFileSync('data/v6/lfm3.jsonl', 'utf8').split('\n', 1)[0]).pi;
  return {
    model,
    port,
    maxOutput,
    temperature,
    maxCalls,
    order,
    sources,
    limits,
    pi: { version: stamp.version, bundle: stamp.bundle },
  };
}
export function checkPi(pi: ReturnType<typeof plan>['pi']) {
  process.env.TEOHE_PI_JS = resolve(
    'live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js',
  );
  const { version, cli } = paths();
  if (version !== pi.version || sha(readFileSync(cli)) !== pi.bundle) throw Error('pi-version');
}
export function summarize(rows: Row[], setupMs: number) {
  return arms.map((arm) => {
    const items = rows.filter((r) => r.arm === arm);
    const sum = (f: (r: Row) => number) => items.reduce((n, r) => n + f(r), 0);
    const passed = sum((r) => Number(r.result.pass));
    const setup = arm === 'teohe6' || arm === 'v7Hybrid' ? setupMs : 0;
    const ms = sum((r) => r.result.ms) + setup;
    const input = sum((r) => r.result.input),
      output = sum((r) => r.result.output);
    return {
      arm,
      n: items.length,
      passed,
      calls: sum((r) => r.result.calls),
      input,
      output,
      setup,
      ms,
      localPass: sum((r) => Number(r.result.pass && !r.result.calls)),
      hints: sum((r) => r.events.filter((e) => e.kind === 'hint' && e.data).length),
      msPerPass: passed ? ms / passed : null,
      tokensPerPass: passed ? (input + output) / passed : null,
    };
  });
}
