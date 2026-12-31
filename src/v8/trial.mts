import { Budget } from '../budget.mts';
import { count, record } from '../bridge.mts';
import { sha } from '../manifest.mts';
import { Tape, stopwatch, type Event } from '../trace.mts';
import { initialChecks } from '../v6/evolve.mts';
import { registry } from '../v6/strategy.mts';
import { hints } from '../v7/protocol.mts';
import { extra } from '../v7/prompt.mts';
import { repair } from '../v7/strategy.mts';
import { catalog, toolSession } from '../v7/tools.mts';
import { work } from '../v7/work.mts';
import type { Slot, Study } from './design.mts';
import type { Dispatch } from './dispatch.mts';
import type { Receipt } from './provider.mts';

type Input = { dispatch: Dispatch } | { events: Event[] };

function readReceipt(data: unknown, plan: Study): Receipt {
  if (
    !record(data) ||
    typeof data.sent !== 'boolean' ||
    typeof data.systemHash !== 'string' ||
    !count(data.systemChars) ||
    (data.sent && !/^[0-9a-f]{64}$/.test(data.systemHash)) ||
    (data.error !== undefined &&
      (typeof data.error !== 'string' || !/^[a-z0-9-]{1,55}$/.test(data.error))) ||
    (!data.reply && !data.error)
  )
    throw Error('bad-receipt');
  const r = data.reply;
  if (
    r !== undefined &&
    (!data.sent ||
      !record(r) ||
      typeof r.answer !== 'string' ||
      !count(r.input) ||
      !r.input ||
      !count(r.output) ||
      !(r.model === null || typeof r.model === 'string') ||
      !(r.cached === null || (count(r.cached) && r.cached <= r.input)) ||
      (r.finish !== 'stop' && r.finish !== 'length') ||
      (!data.error && (r.input + r.output > plan.limits.context || r.output > plan.maxOutput)))
  )
    throw Error('bad-usage');
  return data as Receipt;
}

export async function trial(plan: Study, slot: Slot, program: string, source: Input) {
  const item = work(slot.task, 'evaluation');
  const fragments = hints();
  const tape = new Tape('events' in source ? source.events : undefined);
  const elapsed = stopwatch(tape);
  const budget = new Budget(plan.limits, elapsed);
  const remaining = () => budget.remaining();
  const log = (name: string, value: unknown) => tape.record('policy.' + name, value);
  const cache = new Map<string, string>();
  let checks = 0,
    calls = 0,
    input = 0,
    output = 0,
    unknown = false,
    hintCount = 0;
  let error: string | null = null;
  if (!item.check(item.original).feedback) throw Error('invalid-original');
  function check(candidate: string) {
    if (++checks > plan.checkLimit || !remaining().ms) throw Error('check-budget');
    const feedback = cache.get(candidate) ?? item.check(candidate).feedback;
    cache.set(candidate, feedback);
    tape.record('check', { candidate, feedback });
    return feedback;
  }
  async function ask(role: string, prompt: string) {
    const ms = remaining().ms;
    if (!ms) throw Error('trial-timeout');
    const release = budget.take();
    let charge: number | null = null;
    try {
      tape.record('dispatch', { role, promptHash: sha(prompt) });
      const receipt = readReceipt(
        tape.sample(
          'receipt',
          'dispatch' in source ? await source.dispatch(slot.arm, prompt, ms) : undefined,
        ),
        plan,
      );
      calls += Number(receipt.sent);
      if (receipt.reply) {
        input += receipt.reply.input;
        output += receipt.reply.output;
        const n = receipt.reply.input + receipt.reply.output;
        if (n <= plan.limits.context) charge = n;
      } else if (receipt.sent) unknown = true;
      if (receipt.error || !receipt.reply) {
        error = receipt.error ?? 'invalid-response';
        throw Error('dispatch-failed');
      }
      return receipt.reply.answer;
    } finally {
      release(charge);
    }
  }
  const tools = toolSession(catalog, item.task.prompt, check, log, plan.checkLimit + 1);
  const arm = slot.arm;
  let answer = '';
  try {
    if (arm === 'teohe8' || arm === 'v7Hybrid') {
      answer = await repair(
        {
          remaining,
          record: log,
          read: () => tools.run({ tool: 'readPublic' }),
          check: (answer) => tools.run({ tool: 'checkCandidate', answer }),
          request: (base, trigger) => {
            const hint = extra(fragments, true, trigger);
            if (hint) hintCount++;
            tape.record('hint', hint ? trigger : null);
            return ask('worker', hint ? base + '\n' + hint : base);
          },
        },
        item.original,
        program,
        { initialChecks: arm === 'teohe8' ? plan.initialChecks : initialChecks },
      );
    } else if (arm === 'teohe6' || arm === 'retry4' || arm === 'pi') {
      answer = await registry(program)[arm]({
        task: item.task,
        ask,
        check,
        remaining,
        record: log,
      });
    } else answer = await ask('worker', item.task.prompt);
  } catch (e) {
    if (
      !(e instanceof Error) ||
      !['dispatch-failed', 'trial-timeout', 'check-budget', 'budget'].includes(e.message)
    )
      throw e;
    error ??= e.message;
  } finally {
    tools.close();
  }
  if (remaining().active) throw Error('unsettled-budget');
  const success = !error && item.score(answer);
  const ms = elapsed();
  if (ms > plan.limits.ms) error = 'trial-timeout';
  const result = {
    pass: !error && success,
    error,
    answer,
    calls,
    checks,
    ms,
    hintCount,
    input: unknown ? null : input,
    output: unknown ? null : output,
  };
  tape.record('score', result);
  tape.done();
  return { ...slot, result, events: tape.events };
}
export type Row = Awaited<ReturnType<typeof trial>>;
