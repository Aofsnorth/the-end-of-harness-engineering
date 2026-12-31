import { address } from '../../pi.mts';
import { parseReply, type Reply } from '../api/gateway.mts';
import { count, record } from '../bridge.mts';
import { sha } from '../manifest.mts';
import type { Study } from './design.mts';

export type Receipt = {
  systemHash: string;
  systemChars: number;
  sent: boolean;
  reply?: Reply;
  error?: string;
};
export type Backend = { model: string; port: number; key?: string };
export type Complete = (system: string, prompt: string, signal: AbortSignal) => Promise<Receipt>;
export function provider(plan: Study, endpoint: Backend): Complete {
  const { model, port, key } = endpoint;
  if (key && (!plan.models.includes(model) || port !== plan.gatewayPort))
    throw Error('unexpected-api');
  const url = address(port) + (key ? '/chat/completions' : '/infer');
  let calls = 0,
    tokens = 0;
  let blocked = false;
  return async (system, prompt, signal) => {
    const receipt: Receipt = { systemHash: sha(system), systemChars: system.length, sent: false };
    if (
      blocked ||
      calls >= plan.maxCallsPerModel ||
      tokens + plan.limits.context > plan.maxTokensPerModel
    ) {
      return { ...receipt, error: 'study-limit' };
    }
    if (signal.aborted) return { ...receipt, error: 'timeout' };
    const messages = [
      { role: 'system', content: system },
      { role: 'user', content: prompt },
    ];
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    const body = key
      ? {
          model,
          messages,
          temperature: plan.temperature,
          max_tokens: plan.maxOutput,
          stream: false,
        }
      : { model, messages };
    calls++;
    receipt.sent = true;
    tokens += plan.limits.context;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        redirect: 'error',
        signal,
      });
      if (!res.ok) {
        if (key && [401, 403, 402, 429].includes(res.status)) blocked = true;
        return { ...receipt, error: 'http-' + res.status };
      }
      const raw: unknown = await res.json();
      let reply: Reply;
      if (key) {
        reply = parseReply(raw);
        if (JSON.stringify(reply).includes(key)) throw Error('credential');
      } else {
        if (
          !record(raw) ||
          !count(raw.input) ||
          !count(raw.output) ||
          !count(raw.cacheRead) ||
          typeof raw.text !== 'string' ||
          (raw.finish !== 'length' && raw.finish !== 'stop')
        )
          throw Error('bad-local');
        reply = {
          answer: raw.text.trim(),
          input: raw.input,
          output: raw.output,
          cached: raw.cacheRead,
          model,
          finish: raw.finish,
        };
      }
      tokens += reply.input + reply.output - plan.limits.context;
      receipt.reply = reply;
      if (reply.output > plan.maxOutput || reply.input + reply.output > plan.limits.context)
        receipt.error = 'context-limit';
      return receipt;
    } catch {
      return { ...receipt, error: signal.aborted ? 'timeout' : 'unverified-response' };
    }
  };
}
