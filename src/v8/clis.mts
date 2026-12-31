import { once } from 'node:events';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { address } from '../../pi.mts';
import { parseReply } from '../api/gateway.mts';
import { record, type Measurement } from '../bridge.mts';
import { claude, claudeVersion } from '../harness/claude.mts';
import { deepseek, deepseekVersion } from '../harness/deepseek.mts';
import { minimax, minimaxVersion } from '../harness/minimax.mts';
import { opencode, opencodeVersion } from '../harness/opencode.mts';
import { normalize, protocolFor, reply } from '../harness/wire.mts';

const clients = { deepseek, minimax, opencode, claude };
export type Cli = keyof typeof clients;
export const cliVersions = {
  deepseek: deepseekVersion,
  minimax: minimaxVersion,
  opencode: opencodeVersion,
  claude: claudeVersion,
};

export function publicCliRequest(body: unknown, model: string, prompt: string, cwd: string) {
  const request = normalize(body, model, prompt, cwd);
  const context = request.messages[0].content;
  if (
    /[a-z]:[\\/]|\\\\[^\\]|\/(?:home|tmp|private|Users)\/|(?:api[_-]?key|bearer|password|authorization)\s*[=:"]|\bsk-[a-z0-9_-]{8,}/i.test(
      context,
    )
  )
    throw Error('private-cli-context');
  return { ...request, stream: false, max_tokens: 96 };
}

async function cleanup(root: string, cwd: string) {
  if (dirname(cwd) !== root || (await realpath(cwd)) !== cwd) throw Error('unsafe-cli-cleanup');
  await rm(cwd, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}

// Keep each native CLI's instruction overhead. The only upstream here is the
// study's single-call loopback gateway, which owns actual provider credentials.
export async function runCli(
  arm: Cli,
  model: string,
  prompt: string,
  port: number,
  ms: number,
): Promise<string> {
  const url = address(port) + '/chat/completions';
  if (
    !Object.hasOwn(clients, arm) ||
    !/^[\w][\w./-]{0,99}$/.test(model) ||
    !prompt.trim() ||
    !Number.isSafeInteger(ms) ||
    ms < 1
  )
    throw Error('invalid-cli-request');
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(ms)]);
  const root = await realpath(tmpdir());
  const cwd = await mkdtemp(join(root, 'teohe-v8-'));
  let requests = 0;
  let captured: string | undefined;
  let reason = 'cli-execution';
  const proxy = createServer(async (req, res) => {
    if (
      ++requests !== 1 ||
      req.method !== 'POST' ||
      req.headers.origin !== undefined ||
      req.headers.host !== '127.0.0.1:' + req.socket.localPort
    ) {
      res.writeHead(403).end();
      return;
    }
    try {
      const protocol = protocolFor(req.url);
      if ((protocol === 'anthropic') !== (arm === 'claude')) throw Error();
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 131072) throw Error();
        chunks.push(chunk);
      }
      const raw: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const body = publicCliRequest(raw, model, prompt, cwd);
      reason = 'cli-gateway';
      const response = await fetch(url, {
        method: 'POST',
        signal,
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer offline-test' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw Error();
      const { answer, input, output, finish } = parseReply(await response.json());
      reason = 'cli-output';
      captured = answer;
      // Only the four wire fields consumed by the frozen CLI serializer exist on
      // a chat endpoint. Do not invent local tokenizer, memory or timing fields.
      const wire: Pick<Measurement, 'text' | 'input' | 'output' | 'finish'> = {
        text: answer,
        input,
        output,
        finish,
      };
      reply(res, protocol, model, wire as Measurement, record(raw) && raw.stream === true);
    } catch {
      if (reason === 'cli-execution') reason = 'cli-request';
      if (!res.headersSent) res.writeHead(400).end();
    }
  });
  try {
    proxy.listen(0, '127.0.0.1');
    await once(proxy, 'listening', { signal });
    const addr = proxy.address();
    if (!addr || typeof addr === 'string') throw Error();
    const result = await clients[arm]({ cwd, port: addr.port, model, prompt, signal });
    if (requests !== 1 || captured === undefined || result !== captured) throw Error();
    return result;
  } catch {
    throw Error(signal.aborted ? 'timeout' : reason);
  } finally {
    controller.abort();
    proxy.close();
    proxy.closeAllConnections();
    await cleanup(root, cwd);
  }
}
