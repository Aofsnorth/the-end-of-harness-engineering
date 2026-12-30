import { defaults } from '../budget.mts';
import { session } from '../controller.mts';
import { type Arm, registry, usesPack } from '../strategies.mts';
import { privatePass, sublist } from './sublist.mts';

type TrialOptions = Omit<Parameters<typeof session>[1], 'sol' | 'limits'>;
const failures = new Set([
  'timeout',
  'provider',
  'cancelled',
  'budget',
  'Insufficient team budget',
]);

export async function quixTrial(arm: Arm, options: TrialOptions) {
  const { ctx, elapsed, tape, captures, finish } = session(sublist, {
    ...options,
    sol: usesPack(arm),
  });
  let answer = '';
  let error: string | null = null;
  try {
    answer = await registry[arm](ctx);
  } catch (cause) {
    if (!(cause instanceof Error && failures.has(cause.message))) throw cause;
    error = cause.message;
  }
  if (ctx.remaining().active) throw new Error('Unfinished QuixBugs workers');
  const before = elapsed();
  const dev = !error && ctx.check(answer) === '';
  const checked = dev && privatePass(answer);
  const ms = elapsed();
  if (ms > defaults.ms) error = 'timeout';
  const result = {
    answer,
    dev,
    pass: checked && !error,
    error,
    ms,
    verifyMs: ms - before,
    dispatched: tape.events.filter((e) => e.kind === 'dispatch').length,
    completed: captures.length,
    tokens:
      error || captures.some((c) => !c.usage)
        ? null
        : captures.reduce((total, c) => total + (c.usage ? c.usage.input + c.usage.output : 0), 0),
  };
  tape.record('quix.score', result);
  await finish();
  return { arm, result, events: tape.events };
}
