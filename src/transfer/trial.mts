import { type Completion, type Provider, record } from '../bridge.mts';
import { type Profile, validateCompletion } from '../portable/adapter.mts';
import { Budget, defaults } from '../budget.mts';
import { Tape, stopwatch } from '../trace.mts';
import { exposed } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { transfer } from './problems.mts';
import { gradeTransfer } from './grade.mts';
import { type Arm, strategies, checkLimit } from './strategies.mts';
import type { Context } from '../contracts.mts';

export const limits = Object.freeze({ ...defaults, calls: 4, tokens: 4 * defaults.context });
export type Slot = { arm: Arm; task: string };
type Source = { provider: Provider } | { events: unknown[] };

export async function play(slot: Slot, profile: Profile, input: Source) {
  const exercise = transfer.find((t) => t.id === slot.task);
  if (!exercise) throw Error('Unknown transfer task');
  const tape = new Tape('events' in input ? input.events : undefined);
  const elapsed = stopwatch(tape);
  const budget = new Budget(limits, elapsed);
  const measured: Completion[] = [];
  let checks = 0;
  const initial = inspect(exercise, exercise.original);
  if (!initial) throw Error('Initial patch unexpectedly passes');
  tape.record('snapshot', { ...exposed(exercise), initial, original: exercise.original });
  const ctx: Context = {
    task: exposed(exercise),
    remaining: () => budget.remaining(),
    record: (kind, data) => tape.record('policy.' + kind, data),
    check(answer) {
      if (checks >= checkLimit) throw Error('budget');
      checks++;
      const feedback = inspect(exercise, answer);
      tape.record('check', { answer, feedback });
      return feedback;
    },
    async ask(role, prompt) {
      const left = budget.remaining().ms;
      if (left <= 0) throw Error('timeout');
      const release = budget.take();
      let cost: number | null = null;
      try {
        tape.record('dispatch', { role, prompt });
        let response: unknown;
        if ('provider' in input) {
          const signal = AbortSignal.timeout(left);
          try {
            response = await input.provider(prompt, false, left, signal);
            signal.throwIfAborted();
          } catch {
            response = { failure: signal.aborted ? 'timeout' : 'provider' };
          }
        }
        const raw = tape.sample('completion', response);
        if (record(raw) && (raw.failure === 'timeout' || raw.failure === 'provider'))
          throw Error(raw.failure);
        const value = validateCompletion(raw, prompt, profile);
        if (!value.usage) throw Error('Unmeasured transfer call');
        cost = value.usage.input + value.usage.output;
        measured.push(value);
        return value.answer;
      } finally {
        release(cost);
      }
    },
  };
  let answer = '',
    error: string | null = null;
  try {
    answer = await strategies[slot.arm](ctx);
  } catch (e) {
    if (!(e instanceof Error) || !['provider', 'timeout', 'budget'].includes(e.message)) throw e;
    error = e.message;
  }
  if (budget.remaining().active) throw Error('Unfinished calls');
  const before = elapsed();
  const dev = !error && inspect(exercise, answer) === '';
  const checked = !error && gradeTransfer(exercise, answer);
  const ms = elapsed();
  if (ms > limits.ms) error = 'timeout';
  const result = {
    answer,
    dev,
    error,
    pass: !error && checked,
    ms,
    verifyMs: ms - before,
    checks,
    calls: tape.events.filter((e) => e.kind === 'dispatch').length,
    input: error ? null : measured.reduce((n, c) => n + (c.usage?.input ?? 0), 0),
    output: error ? null : measured.reduce((n, c) => n + (c.usage?.output ?? 0), 0),
  };
  tape.record('score', result);
  tape.done();
  return { ...slot, result, events: tape.events };
}
export type Row = Awaited<ReturnType<typeof play>>;
