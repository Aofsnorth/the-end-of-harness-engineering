import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';
import { isDeepStrictEqual } from 'node:util';
import { address, requestPi } from '../../pi.mts';
import { count, record, type Completion, type Measurement, type Provider } from '../bridge.mts';

export type Profile = {
  model: string;
  revision: string;
  tokenizerRevision: string;
  backend: string;
  context: number;
  maxOutput: number;
  sampling: 'greedy';
  thinking: false;
  files: Record<string, string>;
};

// The study owns the pinned values. The server cannot choose its own acceptance criteria.
function checkProfile(profile: Profile) {
  if (
    !record(profile) ||
    typeof profile.model !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_./-]*$/.test(profile.model) ||
    typeof profile.revision !== 'string' ||
    !profile.revision.trim() ||
    typeof profile.tokenizerRevision !== 'string' ||
    !profile.tokenizerRevision.trim() ||
    profile.backend !== 'transformers' ||
    profile.context !== 4096 ||
    !count(profile.maxOutput) ||
    profile.maxOutput < 1 ||
    profile.maxOutput > 96 ||
    profile.sampling !== 'greedy' ||
    profile.thinking !== false ||
    !record(profile.files) ||
    !Object.keys(profile.files).length ||
    !Object.entries(profile.files).every(
      ([name, hash]) =>
        name.trim().length > 0 && typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash),
    )
  )
    throw Error('Invalid local text profile');
}

export function validateEngine(meta: unknown, profile: Profile): Record<string, unknown> {
  checkProfile(profile);
  if (
    !record(meta) ||
    meta.concurrency !== 1 ||
    meta.toolExecution !== false ||
    !record(meta.probe) ||
    meta.probe.valid !== true ||
    meta.probe.execution !== false ||
    !Object.entries(profile).every(([key, value]) => isDeepStrictEqual(meta[key], value))
  )
    throw Error('Engine metadata differs from the pinned text profile');
  return meta;
}

export async function metadata(
  port: number,
  profile: Profile,
  signal = AbortSignal.timeout(10000),
) {
  checkProfile(profile);
  signal.throwIfAborted();
  const response = await fetch(address(port) + '/meta', { redirect: 'error', signal });
  if (!response.ok) throw Error('Local metadata unavailable');
  return validateEngine(await response.json(), profile);
}

function textRequest(body: unknown, prompt: string, profile: Profile) {
  if (
    !record(body) ||
    body.model !== profile.model ||
    !Array.isArray(body.messages) ||
    body.messages.length !== 2 ||
    (body.tools !== undefined && !isDeepStrictEqual(body.tools, []))
  )
    throw Error('Unexpected local text request');
  const messages = body.messages.map((message: unknown, i: number) => {
    const role = i === 0 ? 'system' : 'user';
    if (!record(message) || message.role !== role) throw Error('Unexpected role');
    const part = message.content;
    const value =
      Array.isArray(part) && part.length === 1 && part[0]?.type === 'text' ? part[0].text : part;
    if (typeof value !== 'string' || (role === 'user' && value !== prompt))
      throw Error('Prompt mismatch');
    const content =
      role === 'system' ? value.replace(/<cwd>[\s\S]*?<\/cwd>/g, '<cwd>/workspace</cwd>') : value;
    return { role, content };
  });
  return { model: profile.model, messages, tools: [] };
}

const duration = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
function measurement(usage: unknown, profile: Profile): usage is Measurement {
  return (
    record(usage) &&
    typeof usage.text === 'string' &&
    typeof usage.rendered === 'string' &&
    !!usage.rendered.trim() &&
    count(usage.input) &&
    usage.input > 0 &&
    usage.input + profile.maxOutput <= profile.context &&
    count(usage.output) &&
    usage.output > 0 &&
    usage.output <= profile.maxOutput &&
    Array.isArray(usage.outputIds) &&
    usage.outputIds.length === usage.output &&
    usage.outputIds.every(count) &&
    (usage.finish === 'stop' ||
      (usage.finish === 'length' && usage.output === profile.maxOutput)) &&
    count(usage.systemStandalone) &&
    usage.toolDelta === 0 &&
    usage.cacheRead === 0 &&
    count(usage.peakBytes) &&
    count(usage.freeBytes) &&
    duration(usage.inferenceMs) &&
    (usage.ttftMs === null || duration(usage.ttftMs)) &&
    (usage.decodeMs === null || duration(usage.decodeMs))
  );
}

export function validateCompletion(raw: unknown, prompt: string, profile: Profile): Completion {
  checkProfile(profile);
  if (
    !record(raw) ||
    !measurement(raw.usage, profile) ||
    raw.answer !== raw.usage.text.trim() ||
    !isDeepStrictEqual(raw.tools, [])
  )
    throw Error('Invalid local text completion');
  const request = textRequest(raw.request, prompt, profile);
  if (!isDeepStrictEqual(raw.request, request)) throw Error('Noncanonical text request');
  return { answer: raw.usage.text.trim(), request, usage: raw.usage, tools: [] };
}

function reply(res: ServerResponse, model: string, usage: Measurement) {
  const base = {
    id: 'local',
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model,
  };
  const send = (chunk: object) =>
    res.write('data: ' + JSON.stringify({ ...base, ...chunk }) + '\n\n');
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  send({
    choices: [{ index: 0, delta: { role: 'assistant', content: usage.text }, finish_reason: null }],
  });
  send({
    choices: [{ index: 0, delta: {}, finish_reason: usage.finish }],
    usage: {
      prompt_tokens: usage.input,
      completion_tokens: usage.output,
      total_tokens: usage.input + usage.output,
    },
  });
  res.end('data: [DONE]\n\n');
}

export function portable(port: number, profile: Profile): Provider {
  checkProfile(profile);
  const pinned = structuredClone(profile);
  const url = address(port) + '/infer';
  return async (prompt, sol, left, abort) => {
    abort.throwIfAborted();
    if (sol) throw Error('Text-only adapter does not support tools');
    if (!count(left) || left < 1) throw Error('budget');
    const signal = AbortSignal.any([abort, AbortSignal.timeout(left)]);
    await metadata(port, pinned, signal);
    let capture: Completion | undefined;
    let calls = 0;
    const proxy = createServer(async (req, res) => {
      if (
        req.method !== 'POST' ||
        req.url !== '/v1/chat/completions' ||
        req.headers.origin ||
        ++calls !== 1
      ) {
        res.writeHead(403).end();
        return;
      }
      try {
        const chunks: Buffer[] = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 65536) throw Error('Request too large');
          chunks.push(chunk);
        }
        const request = textRequest(
          JSON.parse(Buffer.concat(chunks).toString('utf8')),
          prompt,
          pinned,
        );
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          redirect: 'error',
          signal,
          body: JSON.stringify(request),
        });
        if (!response.ok) throw Error('Inference failed');
        const usage: unknown = await response.json();
        if (!measurement(usage, pinned)) throw Error('Missing local measurements');
        capture = { request, usage, answer: usage.text.trim(), tools: [] };
        reply(res, pinned.model, usage);
      } catch {
        if (!res.headersSent) res.writeHead(400).end();
      }
    });
    proxy.listen(0, '127.0.0.1');
    try {
      await once(proxy, 'listening');
      const addr = proxy.address();
      if (!addr || typeof addr === 'string') throw Error('No local port');
      const result = await requestPi('pi', addr.port, pinned.model, prompt, left, signal);
      if (calls !== 1 || !capture || result.messages !== 1 || result.answer !== capture.answer)
        throw Error('Pi trace mismatch');
      return validateCompletion(capture, prompt, pinned);
    } finally {
      proxy.close();
      proxy.closeAllConnections();
    }
  };
}
