import type { Provider } from '../bridge.mts';
import type { Profile } from '../portable/adapter.mts';
import { exposed } from '../problems.mts';
import { Tape, stopwatch } from '../trace.mts';
import { checkLimit } from '../transfer/strategies.mts';
import { limits } from '../transfer/trial.mts';
import { findCase, development, grade } from './grade.mts';
import { meter } from './meter.mts';
import { registry, type Arm } from './strategy.mts';

type Source = { provider: Provider } | { events: unknown[] };
export type Slot = { task: string; arm: Arm };
export async function trial(slot: Slot, profile: Profile, program: string, input: Source) {
  const item = findCase(slot.task);
  const tape = new Tape('events' in input ? input.events : undefined);
  const elapsed = stopwatch(tape);
  const { ask, usage, remaining } = meter(
    tape,
    elapsed,
    profile,
    'provider' in input ? input.provider : undefined,
  );
  const task = exposed(item.task);
  const initial = development(item, item.task.original);
  if (!initial.feedback) throw Error('Original already passes');
  tape.record('snapshot', { ...task, original: item.task.original, initial });
  const methods = registry(program);
  if (!Object.hasOwn(methods, slot.arm)) throw Error('Unknown strategy');
  // Per-trial exact-key cache. Hits still spend a candidate slot for equal ceilings.
  const cache = new Map<string, string>();
  let cached = 0,
    checks = 0,
    guardRejected = 0;
  function check(answer: string) {
    if (checks + cached >= checkLimit) throw Error('budget');
    if (!remaining().ms) throw Error('timeout');
    const previous = cache.get(answer);
    if (previous !== undefined) {
      cached++;
      tape.record('cache', { answer, feedback: previous });
      return previous;
    }
    const verdict = development(item, answer);
    checks++;
    if (verdict.rejected) guardRejected++;
    tape.record('check', { answer, ...verdict });
    cache.set(answer, verdict.feedback);
    return verdict.feedback;
  }
  let answer = '';
  let error: string | null = null;
  try {
    answer = await methods[slot.arm]({
      task,
      ask,
      remaining,
      check,
      record: (kind, data) => tape.record('policy.' + kind, data),
    });
  } catch (e) {
    if (!(e instanceof Error) || !['provider', 'timeout', 'budget'].includes(e.message)) throw e;
    error = e.message;
  }
  if (remaining().active) throw Error('Unsettled call');
  const before = elapsed();
  const dev = !error && !development(item, answer).feedback;
  const passed = !error && grade(item, answer);
  const ms = elapsed();
  if (ms > limits.ms) error = 'timeout';
  const result = {
    answer,
    error,
    dev,
    pass: !error && passed,
    ms,
    verifyMs: ms - before,
    calls: usage.calls,
    checks,
    cached,
    guardRejected,
    input: error ? null : usage.input,
    output: error ? null : usage.output,
  };
  tape.record('score', result);
  tape.done();
  return { ...slot, result, events: tape.events };
}
export type V6Row = Awaited<ReturnType<typeof trial>>;
