import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';
import { isDeepStrictEqual } from 'node:util';
import { address, requestPi } from '../../pi.mts';
import { record, count } from '../bridge.mts';
import { envelope } from '../v7/prompt.mts';

export type Gateway = { model: string; port: number; temperature: number; maxOutput: number };
export type Reply = {
  answer: string;
  model: string | null;
  input: number;
  output: number;
  cached: number | null;
  finish: 'stop' | 'length';
};

export function requestBody(config: Gateway, prompt: string, body: unknown) {
  const { model, temperature, maxOutput } = config;
  const { messages } = envelope(model, prompt);
  if (
    !record(body) ||
    body.model !== model ||
    !Array.isArray(body.messages) ||
    body.messages.length !== 2 ||
    !isDeepStrictEqual(body.tools ?? [], [])
  )
    throw Error('invalid-pi-request');
  for (const [i, expected] of messages.entries()) {
    const part = body.messages[i];
    if (!record(part) || part.role !== expected.role) throw Error('invalid-message');
    const raw = part.content;
    const value =
      Array.isArray(raw) && raw.length === 1 && raw[0]?.type === 'text' ? raw[0].text : raw;
    if (
      typeof value !== 'string' ||
      (i ? value : value.replace(/<cwd>[\s\S]*?<\/cwd>/g, '<cwd>/workspace</cwd>')) !==
        expected.content
    )
      throw Error('unexpected-content');
  }
  // Only send the agreed text envelope. Never forward headers, cwd or arbitrary Pi fields.
  return { model, messages, temperature, max_tokens: maxOutput, stream: false };
}

export function parseReply(raw: unknown): Reply {
  if (!record(raw) || !Array.isArray(raw.choices) || raw.choices.length !== 1 || !record(raw.usage))
    throw Error('missing-usage-or-choice');
  const choice = raw.choices[0],
    u = raw.usage;
  if (
    !record(choice) ||
    !record(choice.message) ||
    choice.message.role !== 'assistant' ||
    choice.message.tool_calls ||
    choice.message.function_call ||
    typeof choice.message.content !== 'string' ||
    (choice.finish_reason !== 'stop' && choice.finish_reason !== 'length')
  )
    throw Error('invalid-text-output');
  if (
    !count(u.prompt_tokens) ||
    u.prompt_tokens < 1 ||
    !count(u.completion_tokens) ||
    (u.total_tokens !== undefined && u.total_tokens !== u.prompt_tokens + u.completion_tokens)
  )
    throw Error('invalid-token-accounting');
  const cached = record(u.prompt_tokens_details) ? u.prompt_tokens_details.cached_tokens : null;
  return {
    answer: choice.message.content.trim(),
    finish: choice.finish_reason,
    model: typeof raw.model === 'string' ? raw.model : null,
    input: u.prompt_tokens,
    output: u.completion_tokens,
    cached: count(cached) && cached <= u.prompt_tokens ? cached : null,
  };
}

function respond(res: ServerResponse, model: string, reply: Reply) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const chunk = (delta: object, finish: string | null, usage?: object) => {
    const data = {
      id: 'pilot',
      object: 'chat.completion.chunk',
      model,
      created: Math.floor(Date.now() / 1000),
      choices: [{ index: 0, delta, finish_reason: finish }],
      usage,
    };
    res.write('data: ' + JSON.stringify(data) + '\n\n');
  };
  chunk({ role: 'assistant', content: reply.answer }, null);
  chunk({}, reply.finish, {
    prompt_tokens: reply.input,
    completion_tokens: reply.output,
    total_tokens: reply.input + reply.output,
  });
  res.end('data: [DONE]\n\n');
}

export function gateway(config: Gateway, key: string, ceiling: number) {
  const url = address(config.port) + '/chat/completions';
  let sent = 0;
  return async (prompt: string, ms: number): Promise<Reply> => {
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(ms)]);
    let reply: Reply | undefined;
    let failure = 'pi-session';
    let used = false;
    const server = createServer(async (req, res) => {
      if (
        used ||
        req.method !== 'POST' ||
        req.url !== '/v1/chat/completions' ||
        req.headers.origin ||
        req.headers.authorization !== 'Bearer offline-test'
      ) {
        res.writeHead(403).end();
        return;
      }
      used = true;
      try {
        const chunks: Buffer[] = [];
        let length = 0;
        for await (const data of req) {
          length += data.length;
          if (length > 65536) throw Error();
          chunks.push(data);
        }
        const body = requestBody(
          config,
          prompt,
          JSON.parse(Buffer.concat(chunks).toString('utf8')),
        );
        if (sent >= ceiling) {
          failure = 'study-call-limit';
          throw Error();
        }
        sent++;
        failure = 'gateway-transport';
        const response = await fetch(url, {
          method: 'POST',
          redirect: 'error',
          signal,
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify(body),
        });
        failure = 'http-' + response.status;
        if (!response.ok) throw Error();
        failure = 'invalid-gateway-response';
        const raw: unknown = await response.json();
        const parsed = parseReply(raw);
        if (JSON.stringify(parsed).includes(key)) throw Error();
        reply = parsed;
        failure = 'pi-output';
        respond(res, config.model, parsed);
      } catch {
        if (!res.headersSent) res.writeHead(400).end();
      }
    });
    server.listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw Error();
      const result = await requestPi('pi', addr.port, config.model, prompt, ms, signal);
      if (!reply || result.messages !== 1 || result.answer !== reply.answer) throw Error();
      return reply;
    } catch {
      throw Error(signal.aborted ? 'timeout' : failure);
    } finally {
      abort.abort();
      server.close();
      server.closeAllConnections();
    }
  };
}
