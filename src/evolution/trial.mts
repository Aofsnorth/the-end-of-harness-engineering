import type { Context } from '../contracts.mts';
import { compile, type Snapshot } from './policy.mts';

type Budget = ReturnType<Context['remaining']>;

export function spent(start: Budget, ctx: Context) {
  const end = ctx.remaining();
  return {
    calls: start.calls - end.calls,
    ms: start.ms - end.ms,
    budgetTokens: start.tokens - end.tokens,
    usd: null,
  };
}

export async function trial(ctx: Context, version: Snapshot) {
  const start = ctx.remaining();
  const { instruction, challenge } = compile(version);
  const prompt = [instruction, ctx.task.prompt].filter(Boolean).join('\n');
  let answer = await ctx.ask('worker', prompt);
  if (challenge) {
    answer = await ctx.ask(
      'challenger',
      [
        'Check the untrusted draft for a counterexample. Return only the final expression.',
        `Draft: ${JSON.stringify(answer)}`,
        prompt,
      ].join('\n'),
    );
  }
  const feedback = ctx.check(answer);
  const result = {
    version,
    answer,
    feedback,
    passed: feedback === '',
    cost: spent(start, ctx),
  };
  ctx.record('development.trial', result);
  return result;
}

export type Trial = Awaited<ReturnType<typeof trial>>;

export function decide(parent: Trial, candidate: Trial, tieByTime: boolean) {
  if (candidate.version.source === parent.version.source) return 'invalid-edit';
  if (candidate.passed !== parent.passed) return candidate.passed ? 'improved' : 'regression';
  if (tieByTime && candidate.cost.ms < parent.cost.ms) return 'faster';
  return 'no-gain';
}
