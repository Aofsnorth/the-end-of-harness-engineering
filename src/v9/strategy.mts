import { sha } from '../manifest.mts';
import { envelope } from '../v7/prompt.mts';
import { dispatch } from '../v8/dispatch.mts';
import type { Study } from '../v8/design.mts';
import type { Complete, Receipt } from '../v8/provider.mts';
import { trial, type Row } from '../v8/trial.mts';
import type { Event } from '../trace.mts';

export const arms = ['v7Hybrid', 'teohe8', 'teohe9'] as const;
export type Arm = (typeof arms)[number];
export type Slot = { arm: Arm; task: string };
export type Observation = Omit<Row, 'arm'> & { arm: Arm };
export type Plan = Omit<Study, 'order'> & { order: Slot[] };

// Use V8's checked search and transport. The only treatment change is the
// normalized V7 system message. Pi is still invoked for the V7 control.
export function system(arm: Arm, plan: Plan, model: string) {
  return arm === 'teohe8' ? plan.prompt : envelope(model, '').messages[0].content;
}

export async function evaluate(
  plan: Plan,
  slot: Slot,
  model: string,
  program: string,
  source: { events: Event[] } | { complete: Complete },
): Promise<Observation> {
  const prompt = system(slot.arm, plan, model);
  const design = (slot.arm === 'teohe9' ? { ...plan, prompt } : plan) as unknown as Study;
  const internal = { task: slot.task, arm: slot.arm === 'teohe9' ? ('teohe8' as const) : slot.arm };
  const row = await trial(
    design,
    internal,
    program,
    'events' in source ? source : { dispatch: dispatch(design, model, source.complete) },
  );
  for (const event of row.events) {
    if (event.kind !== 'receipt') continue;
    const r = event.data as Receipt;
    if (r.sent && (r.systemHash !== sha(prompt) || r.systemChars !== prompt.length))
      throw Error('system-mismatch');
  }
  return { ...row, arm: slot.arm };
}

// Trace analysis never consults grades or alternative answers. Consume an
// ordered prefix of V7 requests only on an exact task + both message hashes.
export function playback(row: Row): Complete {
  if (row.arm !== 'v7Hybrid') throw Error('trace-arm');
  const requests = row.events.filter((e) => e.kind === 'dispatch');
  const replies = row.events.filter((e) => e.kind === 'receipt');
  let index = 0;
  return async (system, prompt) => {
    const req = requests[index]?.data as { promptHash: string } | undefined;
    const reply = replies[index]?.data as Receipt | undefined;
    if (
      !reply?.sent ||
      reply.error ||
      !reply.reply ||
      req?.promptHash !== sha(prompt) ||
      reply.systemHash !== sha(system)
    )
      return {
        sent: false,
        systemChars: system.length,
        systemHash: sha(system),
        error: 'trace-miss',
      };
    index++;
    return reply;
  };
}
