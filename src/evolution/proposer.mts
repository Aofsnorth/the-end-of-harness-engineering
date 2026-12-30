import type { Context, Strategy } from '../contracts.mts';
import { apply, choices, initialSnapshot } from './policy.mts';
import { randomStream } from './random.mts';
import { spent, trial } from './trial.mts';

const actions = choices(initialSnapshot);
type State = 'passed' | 'failed';
type Weights = Readonly<Record<State, readonly number[]>>;
export interface Proposer {
  readonly trainIds: readonly string[];
  readonly weights: Weights;
}

function softmax(logits: readonly number[]) {
  const peak = Math.max(...logits);
  const exp = logits.map((value) => Math.exp(value - peak));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map((value) => value / sum);
}

function sample(probabilities: readonly number[], target: number) {
  let cumulative = 0;
  for (const [index, probability] of probabilities.entries()) {
    cumulative += probability;
    if (target < cumulative) return index;
  }
  return probabilities.length - 1;
}

/** Tabular REINFORCE with an action-independent, parent-score baseline. No LLM training. */
export async function trainProposer(
  train: readonly Context[],
  seed: number,
  episodes = 3,
  rate = 0.25,
): Promise<Proposer> {
  const trainIds = train.map((ctx) => ctx.task.id);
  if (
    !trainIds.length ||
    new Set(trainIds).size !== trainIds.length ||
    !Number.isSafeInteger(episodes) ||
    episodes <= 0 ||
    !(rate > 0 && rate <= 1)
  ) {
    throw new Error('Invalid proposer training configuration');
  }
  const random = randomStream(seed);
  const weights = {
    passed: actions.map((): number => 0),
    failed: actions.map((): number => 0),
  };
  for (const ctx of train) {
    const start = ctx.remaining();
    const parent = await trial(ctx, initialSnapshot);
    const state = parent.passed ? 'passed' : 'failed';
    for (let step = 0; step < episodes; step++) {
      const probabilities = softmax(weights[state]);
      const selected = sample(probabilities, random());
      const action = actions[selected];
      const child = await trial(ctx, apply(initialSnapshot, action));
      const reward = Number(child.passed);
      const advantage = reward - Number(parent.passed);
      weights[state] = weights[state].map(
        (w, i) => w + rate * advantage * (Number(i === selected) - probabilities[i]),
      );
      ctx.record('proposer.update', {
        step,
        state,
        probabilities,
        action,
        reward,
        advantage,
        logits: [...weights[state]],
      });
    }
    ctx.record('proposer.training', {
      seed,
      episodes,
      rate,
      actions: [...actions],
      cost: spent(start, ctx),
    });
  }
  return Object.freeze({
    trainIds: Object.freeze(trainIds),
    weights: Object.freeze({
      passed: Object.freeze(weights.passed),
      failed: Object.freeze(weights.failed),
    }),
  });
}

/** Freeze before deployment. A tied policy abstains instead of inventing a learned preference. */
export function withProposer(model: Proposer): Strategy {
  const ids = new Set(model.trainIds);
  if (
    !ids.size ||
    ids.size !== model.trainIds.length ||
    ![model.weights.passed, model.weights.failed].every(
      (row) => row.length === actions.length && row.every(Number.isFinite),
    )
  ) {
    throw new Error('Invalid proposer');
  }
  const weights = { passed: [...model.weights.passed], failed: [...model.weights.failed] };
  return async (ctx) => {
    if (ids.has(ctx.task.id)) throw new Error('Proposer training task reused');
    const start = ctx.remaining();
    const parent = await trial(ctx, initialSnapshot);
    const logits = weights[parent.passed ? 'passed' : 'failed'];
    const highest = Math.max(...logits);
    const choice = logits.indexOf(highest);
    const action = choice === logits.lastIndexOf(highest) ? actions[choice] : null;
    const candidate = action ? await trial(ctx, apply(initialSnapshot, action)) : null;
    const improved = candidate?.passed === true && !parent.passed;
    ctx.record('proposer.inference', { action, improved, cost: spent(start, ctx) });
    return improved ? candidate.answer : parent.answer;
  };
}
