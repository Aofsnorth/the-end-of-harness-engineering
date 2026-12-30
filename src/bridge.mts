import { createServer } from 'node:http';
import { once } from 'node:events';
import { requestPi, address } from '../pi.mts';

export const model = 'LiquidAI/LFM3-1.7B';
export const revision = 'f72dfe953f534820b0cbbbff63b003fd2d43ced5';
export const disabledProviders = Object.freeze(['gpt-6.3-astra', 'DeepSeek-V4.1-Flash-1214']);
export const record = (x: unknown): x is Record<string, unknown> =>
  x !== null && typeof x === 'object' && !Array.isArray(x);
export const count = (x: unknown): x is number =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;

export function engineInfo(x: unknown) {
  if (
    !record(x) ||
    x.model !== model ||
    x.revision !== revision ||
    x.tokenizerRevision !== revision ||
    x.backend !== 'transformers' ||
    x.context !== 4096 ||
    x.maxOutput !== 96 ||
    x.thinking !== false ||
    x.sampling !== 'greedy' ||
    x.concurrency !== 1 ||
    x.toolExecution !== false ||
    !record(x.files) ||
    x.files['model.safetensors'] !==
      '135922caef64e81e52af88ede8b7c3ddaa9d6da220a9737fb3065275dbfb4330' ||
    !record(x.probe) ||
    typeof x.probe.valid !== 'boolean'
  )
    throw Error('Unexpected runtime or model');
  return x;
}

export async function metadata(port: number) {
  const res = await fetch(address(port) + '/meta', {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw Error('Local server unavailable');
  return engineInfo(await res.json());
}

export type Measurement = {
  text: string;
  rendered: string;
  input: number;
  output: number;
  outputIds: number[];
  toolDelta: number;
  systemStandalone: number;
  ttftMs: number | null;
  decodeMs: number | null;
  inferenceMs: number;
  peakBytes: number;
  freeBytes: number;
  cacheRead: number;
  finish: 'stop' | 'length';
};
export function isMeasurement(x: unknown): x is Measurement {
  const duration = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  return (
    record(x) &&
    typeof x.text === 'string' &&
    typeof x.rendered === 'string' &&
    x.rendered.endsWith('<think></think>') &&
    count(x.input) &&
    count(x.output) &&
    x.input + x.output <= 4096 &&
    x.output <= 96 &&
    count(x.systemStandalone) &&
    Number.isSafeInteger(x.toolDelta) &&
    x.cacheRead === 0 &&
    count(x.freeBytes) &&
    count(x.peakBytes) &&
    Array.isArray(x.outputIds) &&
    x.outputIds.length === x.output &&
    x.outputIds.every(count) &&
    (x.finish === 'length' || x.finish === 'stop') &&
    duration(x.inferenceMs) &&
    (x.ttftMs === null || duration(x.ttftMs)) &&
    (x.decodeMs === null || duration(x.decodeMs))
  );
}
export type Completion = {
  answer: string;
  usage: Measurement | null;
  request: unknown;
  tools: string[];
};
export type Provider = (
  prompt: string,
  sol: boolean,
  left: number,
  signal: AbortSignal,
) => Promise<Completion>;

function names(input: unknown): string[] {
  if (!Array.isArray(input)) throw Error('Invalid tool list');
  return input.map((t) => {
    if (!record(t) || !record(t.function) || typeof t.function.name !== 'string')
      throw Error('Invalid tool');
    return t.function.name;
  });
}

export function validateInput(body: unknown, sol: boolean) {
  if (
    !record(body) ||
    body.model !== model ||
    !Array.isArray(body.messages) ||
    body.messages.length !== 2
  )
    throw Error('Invalid request');
  const tools = names(body.tools ?? []);
  if (JSON.stringify(tools) !== JSON.stringify(sol ? ['obs_recall'] : []))
    throw Error('Unexpected tools');
  const messages = body.messages.map((m: unknown, i: number) => {
    const role = i === 0 ? 'system' : 'user';
    if (!record(m) || m.role !== role) throw Error('Unexpected role');
    const field = m.content;
    const content =
      Array.isArray(field) && field.length === 1 && field[0]?.type === 'text'
        ? field[0].text
        : field;
    if (typeof content !== 'string') throw Error('Unsupported content');
    return {
      role,
      content:
        role === 'system'
          ? content.replace(/<cwd>[\s\S]*?<\/cwd>/g, '<cwd>/workspace</cwd>')
          : content,
    };
  });
  return { request: { model, messages, tools: body.tools ?? [] }, tools };
}

// The loopback proxy admits exactly one Pi completion per reserved call.
// The native model receives the actual Pi messages and schemas. Never execute its tool output.
export function local(port: number): Provider {
  const url = address(port) + '/infer';
  return async (prompt, sol, left, signal) => {
    signal.throwIfAborted();
    let calls = 0;
    const captured: Completion[] = [];
    const server = createServer(async (req, res) => {
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions' || ++calls !== 1) {
        res.writeHead(403).end();
        return;
      }
      try {
        let data = '';
        for await (const chunk of req) {
          data += chunk;
          if (data.length > 65536) throw Error('Request too large');
        }
        const { tools, request } = validateInput(JSON.parse(data), sol);
        const result = await fetch(url, {
          method: 'POST',
          signal,
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        });
        const usage: unknown = await result.json();
        if (!result.ok || !isMeasurement(usage)) throw Error('Invalid response');
        captured.push({ tools, request, usage, answer: usage.text.trim() });
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        const base = {
          id: 'local',
          object: 'chat.completion.chunk',
          created: Math.floor(Date.now() / 1000),
          model,
        };
        const event = (obj: object) =>
          res.write('data: ' + JSON.stringify({ ...base, ...obj }) + '\n\n');
        event({
          choices: [
            { index: 0, delta: { role: 'assistant', content: usage.text }, finish_reason: null },
          ],
        });
        event({
          choices: [{ index: 0, delta: {}, finish_reason: usage.finish }],
          usage: {
            prompt_tokens: usage.input,
            completion_tokens: usage.output,
            total_tokens: usage.input + usage.output,
          },
        });
        res.end('data: [DONE]\n\n');
      } catch (e) {
        console.error(e instanceof Error ? e.message : 'invalid');
        res.writeHead(400).end();
      }
    });
    server.listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw Error('No local port');
      const reply = await requestPi(sol ? 'sol' : 'pi', addr.port, model, prompt, left, signal);
      const capture = captured[0];
      if (calls !== 1 || reply.messages !== 1 || !capture || reply.answer !== capture.answer)
        throw Error('Pi trace mismatch');
      return capture;
    } finally {
      server.close();
      server.closeAllConnections();
    }
  };
}
