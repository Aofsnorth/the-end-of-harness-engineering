import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';
import { requestPi } from '../../pi.mts';
import { record } from '../bridge.mts';
import { requestBody, type Reply } from '../api/gateway.mts';
import type { Arm, Study } from './design.mts';
import type { Complete, Receipt } from './provider.mts';
import { runCli } from './clis.mts';
import { runOmp } from './omp.mts';
import { sha } from '../manifest.mts';

export function cliSystem(body: unknown, model: string, prompt: string) {
  if (
    !record(body) ||
    body.model !== model ||
    body.stream !== false ||
    !Array.isArray(body.tools) ||
    body.tools.length ||
    !Array.isArray(body.messages) ||
    body.messages.length !== 2
  )
    throw Error('bad-envelope');
  const [s, u] = body.messages;
  if (
    !record(s) ||
    !record(u) ||
    s.role !== 'system' ||
    typeof s.content !== 'string' ||
    !s.content.trim() ||
    u.role !== 'user' ||
    u.content !== prompt ||
    /\b[a-z]:[\\/]|[\\/]users[\\/]|[\\/]home[\\/]|\bsk-[\w-]{10,}|bearer\s+[a-z\d_-]{8,}/i.test(
      s.content,
    )
  )
    throw Error('private-envelope');
  return s.content;
}

function respond(res: ServerResponse, model: string, r: Reply, pi: boolean) {
  const base = { id: 'v8', model, created: Math.floor(Date.now() / 1000) };
  const message = { role: 'assistant', content: r.answer };
  const usage = {
    prompt_tokens: r.input,
    completion_tokens: r.output,
    total_tokens: r.input + r.output,
  };
  if (!pi) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ...base,
        object: 'chat.completion',
        choices: [{ index: 0, message, finish_reason: r.finish }],
        usage,
      }),
    );
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  for (const [delta, finish] of [
    [message, null],
    [{}, r.finish],
  ]) {
    const data = {
      ...base,
      object: 'chat.completion.chunk',
      choices: [{ index: 0, delta, finish_reason: finish }],
      usage: finish ? usage : undefined,
    };
    res.write('data: ' + JSON.stringify(data) + '\n\n');
  }
  res.end('data: [DONE]\n\n');
}

export function dispatch(plan: Study, model: string, complete: Complete) {
  return async (arm: Arm, prompt: string, ms: number): Promise<Receipt> => {
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(ms)]);
    if (arm === 'direct' || arm === 'teohe8') return complete(plan.prompt, prompt, signal);
    const pi = arm === 'pi' || arm === 'retry4' || arm === 'teohe6' || arm === 'v7Hybrid';
    let received: Receipt | undefined;
    let failure = 'cli-execution';
    let used = false;
    const server = createServer(async (req, res) => {
      if (
        used ||
        req.method !== 'POST' ||
        req.url !== '/v1/chat/completions' ||
        req.headers.origin !== undefined ||
        req.headers.host !== '127.0.0.1:' + req.socket.localPort ||
        req.headers.authorization !== 'Bearer offline-test'
      ) {
        res.writeHead(403).end();
        return;
      }
      used = true;
      try {
        failure = 'cli-envelope';
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 131072) throw Error();
          chunks.push(chunk);
        }
        const raw: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const system = pi
          ? requestBody({ ...plan, port: plan.gatewayPort, model }, prompt, raw).messages[0].content
          : cliSystem(raw, model, prompt);
        received = {
          sent: true,
          systemHash: sha(system),
          systemChars: system.length,
          error: 'interrupted',
        };
        received = await complete(system, prompt, signal);
        failure = received.error ?? 'cli-output';
        if (received.error || !received.reply) throw Error();
        respond(res, model, received.reply, pi);
      } catch {
        if (!res.headersSent) res.writeHead(400).end();
      }
    });
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw Error();
      let answer: string;
      if (pi) {
        const result = await requestPi('pi', addr.port, model, prompt, ms, signal);
        if (result.messages !== 1) throw Error();
        answer = result.answer;
      } else if (arm === 'omp') answer = await runOmp(model, prompt, addr.port, ms);
      else answer = await runCli(arm, model, prompt, addr.port, ms);
      if (!received?.reply || received.reply.answer !== answer || received.error) throw Error();
      return received;
    } catch {
      return {
        ...(received ?? { sent: false, systemHash: '', systemChars: 0 }),
        error: signal.aborted ? 'timeout' : failure,
      };
    } finally {
      abort.abort();
      server.close();
      server.closeAllConnections();
    }
  };
}
export type Dispatch = ReturnType<typeof dispatch>;
