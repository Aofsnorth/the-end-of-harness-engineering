import { type Provider, record } from '../bridge.mts';
import { Budget } from '../budget.mts';
import type { Context } from '../contracts.mts';
import { type Profile, validateCompletion } from '../portable/adapter.mts';
import { exposed } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { Tape, stopwatch } from '../trace.mts';
import { checkLimit } from '../transfer/strategies.mts';
import { limits } from '../transfer/trial.mts';
import { gradeFresh } from './grade.mts';
import { fresh } from './problems.mts';
import { type Arm, methods } from './strategy.mts';

export type Slot = { arm: Arm; task: string };
type Source = { provider: Provider } | { events: unknown[] };

async function request(provider: Provider, prompt: string, left: number) {
  const signal = AbortSignal.timeout(left);
  try {
    const reply = await provider(prompt, false, left, signal);
    signal.throwIfAborted();
    return reply;
  } catch {
    return { failure: signal.aborted ? 'timeout' : 'provider' };
  }
}

// Both replay and live run the same checks. Only the model reply and clock can be sampled.
export async function runFresh(slot: Slot, profile: Profile, source: Source) {
  const exercise = fresh.find((t) => t.id === slot.task);
  if (!exercise || !Object.hasOwn(methods, slot.arm)) throw Error('Unknown trial');
  const tape = new Tape('events' in source ? source.events : undefined);
  const elapsed = stopwatch(tape);
  const budget = new Budget(limits, elapsed);
  const task = exposed(exercise);
  const initial = inspect(exercise, exercise.original);
  if (!initial) throw Error('Expected a failing original expression');
  tape.record('snapshot', { ...task, initial, original: exercise.original });
  const usage = { input: 0, output: 0, calls: 0, checks: 0 };
  const ctx: Context = {
    task,
    record: (kind, detail) => tape.record('policy.' + kind, detail),
    remaining: () => budget.remaining(),
    check(answer) {
      if (usage.checks >= checkLimit) throw Error('budget');
      usage.checks++;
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
        usage.calls++;
        tape.record('dispatch', { role, prompt });
        const reply =
          'provider' in source ? await request(source.provider, prompt, left) : undefined;
        const raw = tape.sample('completion', reply);
        if (record(raw) && (raw.failure === 'timeout' || raw.failure === 'provider')) {
          if (Object.keys(raw).length !== 1) throw Error('Unexpected failure payload');
          throw Error(raw.failure);
        }
        const response = validateCompletion(raw, prompt, profile);
        if (!response.usage) throw Error('Missing usage');
        usage.input += response.usage.input;
        usage.output += response.usage.output;
        cost = response.usage.input + response.usage.output;
        return response.answer;
      } finally {
        release(cost);
      }
    },
  };
  let answer = '';
  let error: string | null = null;
  try {
    answer = await methods[slot.arm](ctx);
  } catch (e) {
    if (!(e instanceof Error) || !['provider', 'timeout', 'budget'].includes(e.message)) throw e;
    error = e.message;
  }
  if (budget.remaining().active) throw Error('Unsettled request');
  const before = elapsed();
  const dev = !error && inspect(exercise, answer) === '';
  const checked = !error && gradeFresh(exercise, answer);
  const ms = elapsed();
  if (ms > limits.ms) error = 'timeout';
  const result = {
    ...usage,
    answer,
    error,
    dev,
    pass: !error && checked,
    ms,
    verifyMs: ms - before,
    input: error ? null : usage.input,
    output: error ? null : usage.output,
  };
  tape.record('score', result);
  tape.done();
  return { ...slot, result, events: tape.events };
}
export type FreshRow = Awaited<ReturnType<typeof runFresh>>;
