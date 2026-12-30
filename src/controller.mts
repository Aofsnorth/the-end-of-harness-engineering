import type { Context, Strategy } from './contracts.mts';
import { type Provider, isMeasurement, validateInput, record, type Completion } from './bridge.mts';
import { Budget, defaults, type Limits } from './budget.mts';
import { type Exercise, exposed } from './problems.mts';
import { inspect } from './sandbox.mts';
import { grade } from './evaluator.mts';
import { Tape, stopwatch } from './trace.mts';

type Options = {
  sol: boolean;
  provider?: Provider;
  events?: unknown[];
  signal?: AbortSignal;
  limits?: Limits;
  fixture?: boolean;
};
function checkCapture(x: unknown, sol: boolean, prompt: string, fixture: boolean): Completion {
  if (!record(x) || typeof x.answer !== 'string' || !Array.isArray(x.tools))
    throw Error('Bad capture');
  if (x.usage === null && fixture)
    return { answer: x.answer, usage: null, request: null, tools: [] };
  if (!isMeasurement(x.usage) || x.answer !== x.usage.text.trim())
    throw Error('Model answer mismatch');
  const { request, tools } = validateInput(x.request, sol);
  if (
    JSON.stringify(tools) !== JSON.stringify(x.tools) ||
    request.messages.at(-1)?.content !== prompt
  )
    throw Error('Effective prompt mismatch');
  return { answer: x.answer, usage: x.usage, request, tools };
}
export function session(task: Exercise, options: Options) {
  const tape = new Tape(options.events);
  const elapsed = stopwatch(tape);
  const caps = options.limits ?? defaults;
  const budget = new Budget(caps, elapsed);
  const captures: Completion[] = [];
  let queue = Promise.resolve();
  const initial = inspect(task, task.original);
  if (!initial) throw Error('Broken task unexpectedly passed');
  tape.record('snapshot', { ...exposed(task), original: task.original, initial });
  async function invoke(role: string, prompt: string) {
    const left = budget.remaining().ms;
    if (left <= 0) throw Error('timeout');
    tape.record('dispatch', { role, prompt, sol: options.sol });
    let result: unknown;
    if (!tape.replay) {
      if (!options.provider) throw Error('No provider');
      const timer = AbortSignal.timeout(left);
      const signal = options.signal ? AbortSignal.any([timer, options.signal]) : timer;
      try {
        signal.throwIfAborted();
        result = await options.provider(prompt, options.sol, left, signal);
        signal.throwIfAborted();
      } catch {
        result = {
          failure: options.signal?.aborted ? 'cancelled' : timer.aborted ? 'timeout' : 'provider',
        };
      }
    }
    const raw = tape.sample('completion', result);
    if (record(raw) && ['cancelled', 'timeout', 'provider'].includes(String(raw.failure)))
      throw Error(String(raw.failure));
    const capture = checkCapture(raw, options.sol, prompt, options.fixture ?? false);
    captures.push(capture);
    return capture;
  }
  const ctx: Context = {
    task: exposed(task),
    remaining: () => budget.remaining(),
    record: (event, data) => tape.record('policy.' + event, data),
    check: (answer) => {
      const feedback = inspect(task, answer);
      tape.record('check', { answer, feedback });
      return feedback;
    },
    async ask(role, prompt) {
      tape.record('reserve', { role, prompt });
      const release = budget.take();
      const call = queue.then(() => invoke(role, prompt));
      queue = call.then(
        () => {},
        () => {},
      );
      let spent: number | null = null;
      try {
        const reply = await call;
        if (reply.usage) spent = reply.usage.input + reply.usage.output;
        return reply.answer;
      } finally {
        release(spent);
      }
    },
  };
  return {
    ctx,
    tape,
    captures,
    elapsed,
    finish: async () => {
      await queue;
      tape.done();
    },
  };
}

export async function run(task: Exercise, strategy: Strategy, options: Options) {
  const { ctx, tape, captures, elapsed, finish } = session(task, options);
  let answer = '',
    error: string | null = null;
  try {
    answer = await strategy(ctx);
  } catch (e) {
    if (
      !(e instanceof Error) ||
      !['timeout', 'cancelled', 'budget', 'provider', 'Insufficient team budget'].includes(
        e.message,
      )
    )
      throw e;
    error = e.message;
  }
  await finishQueue();
  const before = elapsed();
  const dev = error === null && ctx.check(answer) === '';
  const checked = error === null && grade(task, answer);
  const after = elapsed();
  if (after > (options.limits ?? defaults).ms) error = 'timeout';
  const pass = !error && checked;
  const result = {
    answer,
    dev,
    error,
    pass,
    ms: after,
    verifyMs: after - before,
    calls: captures.length,
    tokens:
      error || captures.some((c) => !c.usage)
        ? null
        : captures.reduce((n, c) => n + (c.usage ? c.usage.input + c.usage.output : 0), 0),
  };
  tape.record('score', result);
  await finish();
  return { result, events: tape.events };
  async function finishQueue() {
    if (ctx.remaining().active) throw Error('Strategy returned with unjoined workers');
  }
}
