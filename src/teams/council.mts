import type { Context, Strategy } from '../contracts.mts';
import { available, brief, parallel, repair, review } from './delegation.mts';

const cleanRounds = 3;

async function propose(ctx: Context): Promise<string> {
  const findings = await parallel(
    ctx,
    [
      ['researcher-1', 'Summarize relevant syntax and semantics from the reference snapshot only.'],
      [
        'researcher-2',
        'Find pitfalls and edge conditions in the same snapshot. Do not give a solution.',
      ],
    ],
    ctx.task.references,
  );
  const mentors = await parallel(
    ctx,
    [
      ['mentor-1', 'Propose a short implementation plan based on the research.'],
      ['mentor-2', 'Plan how to avoid invalid syntax and forbidden operations.'],
      ['mentor-3', 'Plan how to verify edge cases and prevent regressions.'],
    ],
    findings,
  );
  const plan = await ctx.ask(
    'coordinator',
    brief(ctx, 'Synthesize a short plan for the implementer and boundary analyst.', [
      ...findings,
      ...mentors,
    ]),
  );
  const work = await parallel(
    ctx,
    [
      ['worker-1', 'Implement this plan. Give only one JavaScript expression.'],
      ['worker-2', 'Independently derive edge-case requirements to check before integration.'],
    ],
    [plan],
  );
  return ctx.ask(
    'integrator',
    brief(
      ctx,
      'Reconcile the implementation and edge cases. Return only one JavaScript expression.',
      [plan, ...work],
    ),
  );
}

export const council: Strategy = async (ctx) => {
  let candidate = await propose(ctx);
  let consecutive = 0;
  let round = 0;
  while (consecutive < cleanRounds && available(ctx)) {
    round++;
    const critique = await review(ctx, candidate);
    // Only the controller's development checker can report test success.
    const test = critique === '' ? ctx.check(candidate) : null;
    const issue = critique || test;
    consecutive = issue ? 0 : consecutive + 1;
    ctx.record('council.round', { round, critique, test, consecutive });
    if (issue) {
      if (!available(ctx)) break;
      candidate = await repair(ctx, candidate, issue);
    }
  }
  ctx.record('council.stop', {
    reason: consecutive === cleanRounds ? 'clean' : 'budget',
    consecutive,
  });
  return candidate;
};
