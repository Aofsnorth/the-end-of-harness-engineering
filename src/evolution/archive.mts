import type { Strategy } from '../contracts.mts';
import { suggest } from './adapt.mts';
import { initialSnapshot, proposal } from './policy.mts';
import { spent, trial } from './trial.mts';

/**
 * A local, two-proposal variant of Meta-Harness. The model selects a read-only trace by
 * ID. State cannot outlive the task. The index does not contain the actual answers.
 */
export const metaHarness: Strategy = async (ctx) => {
  const start = ctx.remaining();
  const first = await trial(ctx, initialSnapshot);
  const next = await suggest(ctx, first, 'teohe');
  const second = await trial(ctx, next);
  const archive = { A: first, B: second };
  const index = Object.entries(archive).map(([id, entry]) => ({
    id,
    version: entry.version,
    passed: entry.passed,
    cost: entry.cost,
  }));
  const response = await ctx.ask(
    'archive-reader',
    [
      'Which recorded run should you inspect before proposing another harness edit?',
      JSON.stringify(index),
      'Reply with the single letter A or B.',
    ].join('\n'),
  );
  const read = proposal(response, ['A', 'B'] as const);
  ctx.record('archive.read', { index, response, selected: read?.edit ?? null });
  const entries = [first, second];
  if (read) {
    const selected = archive[read.edit];
    const trace = JSON.stringify({ task: ctx.task.prompt, index, selected });
    const candidate = await suggest(ctx, selected, 'teohe', trace);
    entries.push(await trial(ctx, candidate));
  }
  const best = entries.reduce((a, b) => {
    if (a.passed !== b.passed) return b.passed ? b : a;
    return b.cost.calls < a.cost.calls ? b : a;
  });
  ctx.record('archive.selection', {
    chosen: entries.indexOf(best),
    version: best.version,
    cost: spent(start, ctx),
  });
  return best.answer;
};
