import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { engineInfo, record } from '../bridge.mts';
import { defaults } from '../budget.mts';
import { pilot, random } from '../design.mts';
import { evaluatorHash, fileHash, sha } from '../manifest.mts';
import { arm } from '../strategies.mts';
import { checkSources } from './provenance.mts';
import { sublist } from './sublist.mts';
import { quixTrial } from './trial.mts';

export const schema = 'TEOHE-QUIX-JS-1';
export function protocol(arms: unknown) {
  if (
    !Array.isArray(arms) ||
    !arms.length ||
    !arms.every(arm) ||
    new Set(arms).size !== arms.length
  )
    throw new Error('Invalid QuixBugs arms');
  const order = [...arms];
  const rand = random(pilot.seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const files = [
    'src/quix/sublist.mts',
    'src/quix/trial.mts',
    'src/controller.mts',
    'src/sandbox.mts',
    'src/budget.mts',
    'package-lock.json',
  ];
  return {
    task: sublist.id,
    scope: 'JS port of suffix update only, custom tests',
    upstream: checkSources(),
    evaluator: sha(files.map(fileHash).join('')),
    seed: pilot.seed,
    arms,
    order,
  };
}

export async function verifyRows(
  plan: ReturnType<typeof protocol>,
  entries: unknown[],
  fixture = false,
) {
  if (entries.length !== plan.order.length) throw new Error('Incomplete QuixBugs run');
  const results = [];
  for (const [index, id] of plan.order.entries()) {
    const row = entries[index];
    if (!record(row) || row.arm !== id || !Array.isArray(row.events))
      throw new Error('Invalid QuixBugs row or order');
    const verified = await quixTrial(id, { events: row.events, fixture });
    if (!isDeepStrictEqual(row, verified)) throw new Error('QuixBugs replay mismatch');
    results.push({ arm: id, ...verified.result });
  }
  return results;
}

export async function replay(file: string) {
  const text = readFileSync(file, 'utf8');
  if (sha(text) !== readFileSync(file + '.sha256', 'utf8').trim())
    throw new Error('QuixBugs checksum mismatch');
  const [header, ...rows] = text.trimEnd().split('\n');
  const meta: unknown = JSON.parse(header);
  if (
    !record(meta) ||
    meta.schema !== schema ||
    meta.source !== 'local-inference' ||
    meta.phase !== 'development' ||
    !record(meta.quix) ||
    meta.evaluator !== evaluatorHash() ||
    !isDeepStrictEqual(defaults, meta.limits)
  )
    throw new Error('Invalid QuixBugs manifest');
  engineInfo(meta.engine);
  const plan = protocol(meta.quix.arms);
  if (!isDeepStrictEqual(plan, meta.quix)) throw new Error('QuixBugs protocol mismatch');
  return verifyRows(
    plan,
    rows.map((line): unknown => JSON.parse(line)),
  );
}
