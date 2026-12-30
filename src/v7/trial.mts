import type { Profile } from '../portable/adapter.mts';
import { Tape, stopwatch } from '../trace.mts';
import { limits } from '../transfer/trial.mts';
import { checkLimit } from '../transfer/strategies.mts';
import { meter } from '../v6/meter.mts';
import { trial } from '../v6/trial.mts';
import type { Arm } from '../v6/strategy.mts';
import type { Policy } from './policy.mts';
import type { Hints } from './prompt.mts';
import { repair } from './strategy.mts';
import { toolSession, type Tool } from './tools.mts';
import { auditWire, renderer, type Link } from './traffic.mts';
import { work, type Phase } from './work.mts';

export type Variant = Arm | 'v7Core' | 'v7Hybrid' | 'teohe7';
export type Slot = {
  task: string;
  phase: Phase;
  arm: Variant | 'parent' | 'candidate';
  repeat: number;
};
type Settings = {
  profile: Profile;
  program: string;
  hints: Hints;
  policy: Policy;
  tools: readonly Tool[];
};
type Input = Link | { events: unknown[] };

async function adaptive(slot: Slot, settings: Settings, input: Input) {
  const link = 'events' in input ? undefined : input;
  const item = work(slot.task, slot.phase);
  const tape = new Tape('events' in input ? input.events : undefined);
  const elapsed = stopwatch(tape);
  const { ask, remaining, usage } = meter(tape, elapsed, settings.profile, link?.provider);
  const request = renderer(
    tape,
    settings.profile,
    settings.hints,
    slot.arm !== 'v7Core',
    link,
    remaining,
    ask,
  );
  const initial = item.check(item.original);
  if (!initial.feedback) throw Error('Original already passes');
  tape.record('snapshot', {
    ...item.task,
    original: item.original,
    initial,
    policy: settings.policy,
  });
  const record = (kind: string, data: unknown) => tape.record('policy.' + kind, data);
  const cache = new Map<string, string>();
  let cached = 0,
    checks = 0,
    guardRejected = 0;
  function check(answer: string) {
    if (checks + cached >= checkLimit) throw Error('budget');
    if (!remaining().ms) throw Error('timeout');
    const prior = cache.get(answer);
    if (prior !== undefined) {
      tape.record('cache', { answer, feedback: prior });
      cached++;
      return prior;
    }
    const verdict = item.check(answer);
    checks++;
    if (verdict.rejected) guardRejected++;
    cache.set(answer, verdict.feedback);
    tape.record('check', { answer, ...verdict });
    return verdict.feedback;
  }
  const tools = toolSession(settings.tools, item.task.prompt, check, record, checkLimit + 1);
  let answer = '',
    error: string | null = null;
  try {
    answer = await repair(
      {
        request,
        remaining,
        record,
        read: () => tools.run({ tool: 'readPublic' }),
        check: (answer) => tools.run({ tool: 'checkCandidate', answer }),
      },
      item.original,
      settings.program,
      settings.policy,
    );
  } catch (e) {
    if (!(e instanceof Error) || !['provider', 'budget', 'timeout', 'context'].includes(e.message))
      throw e;
    error = e.message;
  } finally {
    tools.close();
    cache.clear();
  }
  if (remaining().active) throw Error('Outstanding charge');
  const before = elapsed();
  const dev = !error && !item.check(answer).feedback;
  const passed = !error && item.score(answer);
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
  return { result, events: tape.events };
}

export async function play(slot: Slot, settings: Settings, input: Input) {
  const arm = slot.arm;
  const row =
    arm === 'parent' ||
    arm === 'candidate' ||
    arm === 'v7Core' ||
    arm === 'v7Hybrid' ||
    arm === 'teohe7'
      ? await adaptive(slot, settings, input)
      : await trial({ arm, task: slot.task }, settings.profile, settings.program, input);
  auditWire(row.events, settings.profile);
  return { ...slot, result: row.result, events: row.events };
}
export type Row = Awaited<ReturnType<typeof play>>;
