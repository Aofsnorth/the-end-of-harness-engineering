import type { Strategy } from '../contracts.mts';
import { suggest } from './adapt.mts';
import { initialSnapshot } from './policy.mts';
import { randomStream } from './random.mts';
import { spent, trial, type Trial } from './trial.mts';

export interface Outcome {
  readonly quality: number;
  readonly cost: number;
}

export interface ScreeningTask {
  readonly id: string;
  readonly parent: readonly Outcome[];
  readonly candidate: readonly Outcome[];
}

interface Settings {
  readonly seed: number;
  readonly unit: 'ms' | 'tokens' | 'usd';
  readonly draws: number;
  readonly threshold: number;
  readonly qualityLoss: number;
  readonly relativeCostIncrease: number | null;
}

// Normalize independent Exp(1) variates for Dirichlet(1,..,1).
// Each execution's two measurements share the same weight.
function weighted(runs: readonly Outcome[], random?: () => number): Outcome {
  let total = 0;
  let quality = 0;
  let cost = 0;
  for (const observation of runs) {
    const weight = random ? -Math.log(random()) : 1;
    total += weight;
    quality += weight * observation.quality;
    cost += weight * observation.cost;
  }
  return { quality: quality / total, cost: cost / total };
}

function checkInputs(tasks: readonly ScreeningTask[], settings: Settings) {
  if (
    !Number.isSafeInteger(settings.draws) ||
    settings.draws < 1 ||
    ![settings.qualityLoss, settings.threshold].every((v) => v >= 0 && v <= 1) ||
    !['ms', 'tokens', 'usd'].includes(settings.unit) ||
    (settings.relativeCostIncrease !== null &&
      (!Number.isFinite(settings.relativeCostIncrease) || settings.relativeCostIncrease < 0))
  ) {
    throw new Error('Invalid screening settings');
  }
  if (!tasks.length || new Set(tasks.map((task) => task.id)).size !== tasks.length) {
    throw new Error('Expected distinct screening tasks');
  }
  for (const { id, parent, candidate } of tasks) {
    if (
      !id ||
      parent.length !== candidate.length ||
      parent.length < 2 ||
      parent.length !== tasks[0].parent.length
    ) {
      throw new Error('Expected balanced, repeated observations');
    }
    for (const { quality, cost } of [...parent, ...candidate]) {
      if (
        !Number.isFinite(quality) ||
        quality < 0 ||
        quality > 1 ||
        !Number.isFinite(cost) ||
        cost <= 0
      ) {
        throw new Error('Expected normalized quality and positive measured cost');
      }
    }
  }
}

/** ParetoSaddler equations 6–8 condition on the observed tasks. This is not a task CI. */
export function screen(tasks: readonly ScreeningTask[], settings: Settings) {
  checkInputs(tasks, settings);
  const random = randomStream(settings.seed);
  let supportCount = 0;
  for (let i = 0; i < settings.draws; i++) {
    const parent = weighted(tasks.map((task) => weighted(task.parent, random)));
    const candidate = weighted(tasks.map((task) => weighted(task.candidate, random)));
    const deltaQ = candidate.quality - parent.quality;
    const deltaC = (candidate.cost - parent.cost) / parent.cost;
    // Avoid a spurious improvement from rounding on constant, equal observations.
    if (
      (deltaQ > 1e-12 && deltaC <= (settings.relativeCostIncrease ?? Infinity)) ||
      (deltaC < -1e-12 && deltaQ >= -settings.qualityLoss)
    )
      supportCount++;
  }
  const support = supportCount / settings.draws;
  return { settings, support, promote: support >= settings.threshold };
}

/** Deployment is a distinct decision on broader validation evidence. */
export function cheapest<T extends Outcome>(validation: readonly T[], qualityFloor: number) {
  if (!(qualityFloor >= 0 && qualityFloor <= 1)) throw new Error('Invalid quality floor');
  let best: T | null = null;
  for (const row of validation) {
    if (!Number.isFinite(row.cost) || row.cost < 0 || !(row.quality >= 0 && row.quality <= 1))
      throw new Error('Invalid validation estimate');
    if (
      row.quality >= qualityFloor &&
      (!best || row.cost < best.cost || (row.cost === best.cost && row.quality > best.quality))
    )
      best = row;
  }
  return best;
}

function measure(run: Trial): Outcome {
  return { quality: Number(run.passed), cost: run.cost.ms };
}

export const pareto: Strategy = async (ctx) => {
  const start = ctx.remaining();
  const first = await trial(ctx, initialSnapshot);
  const version = await suggest(ctx, first, 'teohe');
  const parent = [first];
  const candidate = [await trial(ctx, version)];
  // AB, BA, AB. Use only the first response from the selected arm as the answer.
  candidate.push(await trial(ctx, version));
  parent.push(await trial(ctx, initialSnapshot), await trial(ctx, initialSnapshot));
  candidate.push(await trial(ctx, version));
  const evidence = {
    id: ctx.task.id,
    parent: parent.map(measure),
    candidate: candidate.map(measure),
  };
  const measured = [...evidence.parent, ...evidence.candidate].every((r) => r.cost > 0);
  const decision =
    measured && version.source !== initialSnapshot.source
      ? screen([evidence], {
          unit: 'ms',
          seed: 1,
          draws: 10_000,
          threshold: 0.7,
          qualityLoss: 0.1,
          relativeCostIncrease: null,
        })
      : null;
  const useCandidate = decision?.promote === true && (!first.passed || candidate[0].passed);
  ctx.record('pareto.screen', {
    evidence,
    measured,
    decision,
    useCandidate,
    cost: spent(start, ctx),
  });
  return useCandidate ? candidate[0].answer : first.answer;
};
