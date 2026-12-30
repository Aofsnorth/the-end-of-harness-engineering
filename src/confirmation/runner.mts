import { session } from '../controller.mts';
import { registry, usesPack } from '../strategies.mts';
import type { Slot } from '../design.mts';
import type { Row } from '../study.mts';
import { gradeConfirmation } from './grade.mts';
import { confirmation } from './problems.mts';
import { limits } from './protocol.mts';

type Source = Pick<Parameters<typeof session>[1], 'provider' | 'events' | 'fixture'>;
const failures = new Set(['timeout', 'provider', 'cancelled', 'budget']);

export async function confirmTrial(slot: Slot, source: Source): Promise<Row> {
  const task = confirmation.find((t) => t.id === slot.task);
  if (!task || usesPack(slot.arm)) throw Error('Unknown task or tool condition');
  const { ctx, tape, captures, elapsed, finish } = session(task, { ...source, sol: false, limits });
  let answer = '',
    error: string | null = null;
  try {
    answer = await registry[slot.arm](ctx);
  } catch (cause) {
    if (!(cause instanceof Error && failures.has(cause.message))) throw cause;
    error = cause.message;
  }
  if (ctx.remaining().active) throw Error('Unfinished confirmation worker');
  const before = elapsed();
  const dev = !error && ctx.check(answer) === '';
  const checked = !error && gradeConfirmation(task, answer);
  const ms = elapsed();
  if (ms > limits.ms) error = 'timeout';
  const result = {
    answer,
    dev,
    error,
    pass: !error && checked,
    ms,
    verifyMs: ms - before,
    calls: captures.length,
    tokens:
      error || captures.some((c) => !c.usage)
        ? null
        : captures.reduce((sum, c) => sum + (c.usage ? c.usage.input + c.usage.output : 0), 0),
  };
  tape.record('score', result);
  await finish();
  return { ...slot, result, events: tape.events };
}
