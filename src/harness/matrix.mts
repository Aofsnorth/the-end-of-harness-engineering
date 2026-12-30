import { existsSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { random } from '../design.mts';
import { fileHash } from '../manifest.mts';
import { verifyPlan } from '../supplement/plan.mts';
import { transfer } from '../transfer/problems.mts';

export const cliNames = ['claude', 'opencode', 'minimax', 'deepseek'] as const;
export type Client = (typeof cliNames)[number];
export type Method = Client | 'pi' | 'retry4' | 'teohe4' | 'formatRetry';
export type Slot = { task: string; method: Method };
export const matrixPath = 'data/harness-plan.json';
export function design(clients: Client[], versions: Record<string, string>) {
  if (
    !clients.length ||
    !clients.every((key) => cliNames.includes(key)) ||
    new Set(clients).size !== clients.length
  )
    throw Error('Invalid CLI set');
  if (
    Object.keys(versions).length !== clients.length ||
    !clients.every((key) => typeof versions[key] === 'string' && versions[key].trim())
  )
    throw Error('Missing CLI versions');
  const plan = verifyPlan();
  const controls: Method[] = ['pi', 'retry4', 'formatRetry', 'teohe4'];
  const methods = [...controls, ...clients];
  const order: Slot[] = transfer.flatMap(({ id }) =>
    methods.map((method) => ({ task: id, method })),
  );
  const seed = 1729;
  const rand = random(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const files = [
    'docs/adr/harness.md',
    'data/nanbeige-plan.json',
    'live/harness_server.py',
    ...['study', 'matrix', 'wire', 'transport', 'live', 'stats', ...clients].map(
      (key) => 'src/harness/' + key + '.mts',
    ),
  ];
  return {
    seed,
    clients,
    versions,
    methods,
    order,
    profile: plan.profile,
    evaluator: plan.evaluator,
    limits: plan.limits,
    locked: Object.fromEntries(files.map((p) => [p, fileHash(p)])),
  };
}
export function matrix() {
  if (!existsSync(matrixPath)) throw Error('Missing harness plan');
  const raw = JSON.parse(readFileSync(matrixPath, 'utf8'));
  const expected = design(raw.clients, raw.versions);
  if (!isDeepStrictEqual(raw, expected)) throw Error('Changed harness design');
  return expected;
}
