import type { Context } from '../contracts.mts';
import { adapt, type Mode } from './adapt.mts';
import {
  blueprints,
  diff,
  initialSnapshot,
  proposal,
  readSnapshot,
  type Snapshot,
} from './policy.mts';
import { spent } from './trial.mts';

type Episode = Awaited<ReturnType<typeof adapt>>;

function disjoint(train: readonly Context[], validation: readonly Context[]) {
  if (!train.length || !validation.length)
    throw new Error('Both training and validation are required');
  const tasks = [...train, ...validation].map((ctx) => ctx.task);
  const families = new Set(train.map((ctx) => ctx.task.family));
  if (
    new Set(tasks.map((task) => task.id)).size !== tasks.length ||
    validation.some((ctx) => families.has(ctx.task.family))
  ) {
    throw new Error('Repeated task or overlapping train and validation families');
  }
}

async function run(tasks: readonly Context[], version: Snapshot, mode: Mode) {
  const episodes: Episode[] = [];
  for (const task of tasks) episodes.push(await adapt(task, version, mode));
  return {
    episodes,
    mean: episodes.filter((entry) => entry.best.passed).length / episodes.length,
  };
}

async function metaEvolve(ctx: Context, initial: Snapshot, history: readonly Episode[]) {
  const start = ctx.remaining();
  const options = blueprints.filter((line) => line !== initial.blueprint);
  const response = await ctx.ask(
    'meta-evolver',
    [
      'Change the strategy of the evolver, not a task answer. Review training outcomes.',
      'solve revises reasoning instructions. audit toggles review. either allows both.',
      `Current strategy: ${initial.blueprint}`,
      ...history.slice(-12).map(({ task, candidate, reason }) =>
        JSON.stringify({
          task,
          change: diff(initial, candidate.version),
          reason,
          passed: candidate.passed,
        }),
      ),
      'Reply with one exact line below followed by # and a short justification.',
      ...options,
    ].join('\n'),
  );
  const update = proposal(response, options);
  const blueprint = update?.edit ?? initial.blueprint;
  const next = readSnapshot({
    ...initial,
    blueprint,
    revision: initial.revision + Number(!!update),
  });
  ctx.record('meta.proposal', {
    initial,
    response,
    update,
    diff: diff(initial, next),
    cost: spent(start, ctx),
  });
  return next;
}

/** One bounded outer search. Callers supply development contexts only. */
export async function predeploy(
  train: readonly Context[],
  validation: readonly Context[],
  initial: Snapshot = initialSnapshot,
  mode: Mode = 'teohe',
): Promise<Snapshot> {
  disjoint(train, validation);
  const baseline = readSnapshot(initial);
  const anchor = train[0];
  const before = await run(train, baseline, mode);
  const alternative = await metaEvolve(anchor, baseline, before.episodes);
  const after = await run(train, alternative, mode);
  const promote = alternative.blueprint !== baseline.blueprint && after.mean > before.mean;
  const chosen = promote ? after : before;
  const blueprint = promote ? alternative : baseline;
  // The best successful trained edit is a reusable seed. No answer is carried into validation.
  const winner = chosen.episodes.find((episode) => episode.reason === 'improved');
  const candidate = winner?.best.version ?? blueprint;
  anchor.record('meta.training', {
    baseline,
    alternative,
    parentMean: before.mean,
    candidateMean: after.mean,
    promote,
    selected: candidate,
    seedTask: winner?.task ?? null,
  });
  const control = await run(validation, baseline, mode);
  const challenge = await run(validation, candidate, mode);
  const regressions = control.episodes
    .filter((entry, i) => entry.best.passed && !challenge.episodes[i].best.passed)
    .map((entry) => entry.task);
  const patch = diff(baseline, candidate);
  const accept = patch !== '' && regressions.length === 0 && challenge.mean > control.mean;
  const selected = accept ? candidate : baseline;
  anchor.record('meta.validation', {
    baseline,
    candidate,
    diff: patch,
    regressions,
    selected,
    action: accept ? 'accept' : 'rollback',
    parentMean: control.mean,
    candidateMean: challenge.mean,
  });
  return selected;
}
