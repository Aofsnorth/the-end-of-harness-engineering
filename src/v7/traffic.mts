import { address } from '../../pi.mts';
import { record, count, type Provider } from '../bridge.mts';
import type { Profile } from '../portable/adapter.mts';
import type { Tape } from '../trace.mts';
import { choose, envelope, extra, validateTraffic, type Hints, type Trigger } from './prompt.mts';

export type Link = { provider: Provider; port: number };
function estimate(raw: unknown, profile: Profile) {
  if (
    !record(raw) ||
    !count(raw.input) ||
    !count(raw.systemStandalone) ||
    !raw.systemStandalone ||
    raw.systemStandalone > raw.input ||
    typeof raw.rendered !== 'string' ||
    !raw.rendered ||
    raw.maxOutput !== profile.maxOutput ||
    raw.context !== profile.context ||
    raw.fits !== raw.input + profile.maxOutput <= profile.context
  )
    throw Error('Invalid context estimate');
  return { input: raw.input, systemStandalone: raw.systemStandalone, rendered: raw.rendered };
}

async function countTokens(port: number, profile: Profile, prompt: string, ms: number) {
  const res = await fetch(address(port) + '/count', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(envelope(profile.model, prompt)),
    signal: AbortSignal.timeout(Math.min(10000, ms)),
  });
  if (!res.ok) throw Error('Tokenizer unavailable');
  return res.json();
}

// Optional hints are budgeted using the real chat template. The server independently
// recounts every final request, including historical arms that have no optional text.
export function renderer(
  tape: Tape,
  profile: Profile,
  hints: Hints,
  hybrid: boolean,
  link: Link | undefined,
  remaining: () => { ms: number },
  ask: (role: string, prompt: string) => Promise<string>,
) {
  return async (base: string, trigger: Trigger) => {
    const hint = extra(hints, hybrid, trigger);
    let expected: ReturnType<typeof estimate> | undefined;
    let prompt = base;
    if (hint) {
      const selected = await choose(
        base,
        hint,
        async (text) => {
          const left = remaining().ms;
          if (!left) throw Error('timeout');
          const value = link
            ? await countTokens(link.port, profile, text, left).catch(() => null)
            : undefined;
          const raw = tape.sample('tokenizer', value);
          if (raw === null) throw Error('provider');
          return estimate(raw, profile);
        },
        profile,
      );
      prompt = selected.prompt;
      expected = selected.estimate;
    }
    tape.record('prompt', {
      trigger,
      hint: hint && prompt !== base ? trigger : null,
      dropped: !!hint && prompt === base,
    });
    const answer = await ask('worker', prompt);
    const reply = tape.events.at(-1)?.data;
    if (!record(reply) || !record(reply.usage)) throw Error('Missing measured reply');
    if (
      expected &&
      (reply.usage.input !== expected.input ||
        reply.usage.rendered !== expected.rendered ||
        reply.usage.systemStandalone !== expected.systemStandalone)
    )
      throw Error('Preflight differed from inference');
    return answer;
  };
}

export function auditWire(events: readonly { kind: string; data: unknown }[], profile: Profile) {
  let prompt: string | undefined;
  for (const ev of events) {
    if (ev.kind === 'dispatch') {
      if (prompt !== undefined || !record(ev.data) || typeof ev.data.prompt !== 'string')
        throw Error('Invalid dispatch');
      prompt = ev.data.prompt;
    }
    if (ev.kind === 'completion') {
      if (prompt === undefined || !record(ev.data)) throw Error('Unpaired completion');
      if (!('failure' in ev.data)) validateTraffic(ev.data.request, profile.model, prompt);
      prompt = undefined;
    }
  }
  if (prompt !== undefined) throw Error('Missing completion');
}
