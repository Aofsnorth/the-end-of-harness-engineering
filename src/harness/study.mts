import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { record, type Completion, type Provider } from '../bridge.mts';
import { sha } from '../manifest.mts';
import { validateEngine, validateCompletion, type Profile } from '../portable/adapter.mts';
import { transfer } from '../transfer/problems.mts';
import { playOneShot } from '../supplement/one-shot.mts';
import { play } from '../transfer/trial.mts';
import { matrix, cliNames, type Slot } from './matrix.mts';

export async function runSlot(
  slot: Slot,
  profile: Profile,
  input:
    | { provider: Provider; receipt?: () => Completion | undefined }
    | { events: unknown[]; unreturned: unknown },
) {
  const { task, method } = slot;
  const row =
    method === 'retry4' || method === 'formatRetry' || method === 'teohe4'
      ? await play({ task, arm: method }, profile, input)
      : await playOneShot(task, profile, input);
  const unreturned =
    'provider' in input
      ? row.result.error
        ? (input.receipt?.() ?? null)
        : null
      : input.unreturned;
  let charge: Completion | null = null;
  if (unreturned !== null) {
    const problem = transfer.find((p) => p.id === task);
    if (!row.result.error || !problem || !cliNames.some((k) => k === method))
      throw Error('Unexpected extra charge');
    charge = validateCompletion(unreturned, problem.prompt, profile);
  }
  return { task, method, result: row.result, events: row.events, unreturned: charge };
}
export type Trial = Awaited<ReturnType<typeof runSlot>>;

export async function verifyHarness(text: string) {
  const [line, ...rest] = text.trimEnd().split('\n');
  const head = JSON.parse(line);
  const plan = matrix();
  if (
    head.schema !== 'TEOHE-harness-1' ||
    head.source !== 'local-inference' ||
    head.phase !== 'exploratory' ||
    head.evaluator !== plan.evaluator ||
    head.pi?.version !== '1.12.0' ||
    head.policy?.toolsExecuted !== 0 ||
    head.policy?.pack !== 'disabled' ||
    !isDeepStrictEqual(head.plan, plan) ||
    !isDeepStrictEqual(head.limits, plan.limits) ||
    !isDeepStrictEqual(plan.versions, head.versions) ||
    rest.length !== plan.order.length
  )
    throw Error('Invalid CLI comparison manifest');
  const engine = validateEngine(head.engine, plan.profile);
  if (engine.effectiveMode !== 'greedy_search') throw Error('Wrong decoding mode');
  const rows: Trial[] = [];
  for (const [i, slot] of plan.order.entries()) {
    const value: unknown = JSON.parse(rest[i]);
    if (!record(value) || !Array.isArray(value.events)) throw Error('Invalid trial');
    const row = await runSlot(slot, plan.profile, {
      events: value.events,
      unreturned: value.unreturned,
    });
    if (!isDeepStrictEqual(row, value)) throw Error('Different CLI replay at slot ' + i);
    rows.push(row);
  }
  return { rows, versions: head.versions as Record<string, string>, engine };
}

export function readHarness(path: string) {
  const text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  if (sha(text) !== readFileSync(path + '.sha256', 'utf8').trim())
    throw Error('Invalid CLI comparison checksum');
  return verifyHarness(text);
}
