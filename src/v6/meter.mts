import { record, type Provider } from '../bridge.mts';
import { Budget } from '../budget.mts';
import { type Profile, validateCompletion } from '../portable/adapter.mts';
import type { Tape } from '../trace.mts';
import { limits } from '../transfer/trial.mts';

async function request(provider: Provider, prompt: string, ms: number) {
  const signal = AbortSignal.timeout(ms);
  try {
    const reply = await provider(prompt, false, ms, signal);
    signal.throwIfAborted();
    return reply;
  } catch {
    return { failure: signal.aborted ? 'timeout' : 'provider' };
  }
}

export function meter(tape: Tape, elapsed: () => number, profile: Profile, provider?: Provider) {
  const budget = new Budget(limits, elapsed);
  const usage = { calls: 0, input: 0, output: 0 };
  async function ask(role: string, prompt: string) {
    const left = budget.remaining().ms;
    if (left <= 0) throw Error('timeout');
    const release = budget.take();
    let cost: number | null = null;
    try {
      usage.calls++;
      tape.record('dispatch', { role, prompt });
      const raw = tape.sample(
        'completion',
        provider ? await request(provider, prompt, left) : undefined,
      );
      if (record(raw) && (raw.failure === 'timeout' || raw.failure === 'provider')) {
        if (Object.keys(raw).length !== 1) throw Error('Ambiguous failure');
        throw Error(raw.failure);
      }
      const value = validateCompletion(raw, prompt, profile);
      if (!value.usage) throw Error('Missing usage');
      usage.input += value.usage.input;
      usage.output += value.usage.output;
      cost = value.usage.input + value.usage.output;
      return value.answer;
    } finally {
      release(cost);
    }
  }
  return { ask, usage, remaining: () => budget.remaining() };
}
