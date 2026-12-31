import { Budget } from '../budget.mts';
import { count, record } from '../bridge.mts';
import { sha } from '../manifest.mts';
import { Tape, stopwatch, type Event } from '../trace.mts';
import { limits } from '../transfer/trial.mts';
import { checkLimit } from '../transfer/strategies.mts';
import { initialChecks } from '../v6/evolve.mts';
import { registry } from '../v6/strategy.mts';
import { hints } from '../v7/protocol.mts';
import { extra } from '../v7/prompt.mts';
import { repair } from '../v7/strategy.mts';
import { catalog, toolSession } from '../v7/tools.mts';
import { work } from '../v7/work.mts';
import type { Reply } from './gateway.mts';

export const arms = ['pi', 'retry4', 'teohe6', 'v7Hybrid'] as const;
export type Arm = (typeof arms)[number];
export type Slot = { task: string; arm: Arm };
type Source = { ask: (prompt: string, ms: number) => Promise<Reply> } | { events: Event[] };

export async function trial(slot: Slot, program: string, maxOutput: number, source: Source) {
  const item = work(slot.task, 'evaluation');
  const fragments = hints();
  const tape = new Tape('events' in source ? source.events : undefined);
  const elapsed = stopwatch(tape);
  const budget = new Budget(limits, elapsed);
  const remaining = () => budget.remaining();
  const log = (name: string, value: unknown) => tape.record('policy.' + name, value);
  const cache = new Map<string, string>();
  let checks = 0,
    calls = 0,
    input = 0,
    output = 0;
  if (!item.check(item.original).feedback) throw Error('initial-already-passes');
  function check(candidate: string) {
    if (++checks > checkLimit || !remaining().ms) throw Error('check-budget');
    const feedback = cache.get(candidate) ?? item.check(candidate).feedback;
    cache.set(candidate, feedback);
    tape.record('check', { candidate, feedback });
    return feedback;
  }
  async function ask(role: string, prompt: string) {
    const ms = remaining().ms;
    if (!ms) throw Error('time-budget');
    const release = budget.take();
    let charge: number | null = null;
    try {
      calls++;
      tape.record('dispatch', { role, sha256: sha(prompt) });
      const value = tape.sample(
        'completion',
        'ask' in source ? await source.ask(prompt, ms) : undefined,
      );
      if (
        !record(value) ||
        typeof value.answer !== 'string' ||
        !count(value.input) ||
        value.input < 1 ||
        !count(value.output) ||
        value.output > maxOutput ||
        !['length', 'stop'].includes(String(value.finish)) ||
        !(value.model === null || typeof value.model === 'string') ||
        !(value.cached === null || (count(value.cached) && value.cached <= value.input))
      )
        throw Error('invalid-usage-or-output-limit');
      charge = value.input + value.output;
      input += value.input;
      output += value.output;
      return value.answer;
    } finally {
      release(charge);
    }
  }
  const tools = toolSession(catalog, item.task.prompt, check, log, checkLimit + 1);
  let answer: string;
  try {
    if (slot.arm === 'v7Hybrid') {
      answer = await repair(
        {
          remaining,
          record: log,
          read: () => tools.run({ tool: 'readPublic' }),
          check: (answer) => tools.run({ tool: 'checkCandidate', answer }),
          request: (base, trigger) => {
            const hint = extra(fragments, true, trigger);
            tape.record('hint', hint ? trigger : null);
            return ask('worker', hint ? base + '\n' + hint : base);
          },
        },
        item.original,
        program,
        { initialChecks },
      );
    } else {
      answer = await registry(program)[slot.arm]({
        task: item.task,
        ask,
        check,
        remaining,
        record: log,
      });
    }
  } finally {
    tools.close();
  }
  const pass = item.score(answer);
  const ms = elapsed();
  if (ms > limits.ms || remaining().active) throw Error('trial-budget');
  const result = { answer, pass, ms, calls, input, output, checks };
  tape.record('score', result);
  tape.done();
  return { ...slot, result, events: tape.events };
}
export type Row = Awaited<ReturnType<typeof trial>>;
