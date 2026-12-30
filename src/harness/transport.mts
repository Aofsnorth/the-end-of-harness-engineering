import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { address } from '../../pi.mts';
import { record, type Completion, type Provider } from '../bridge.mts';
import { metadata, validateCompletion, type Profile } from '../portable/adapter.mts';
import { normalize, protocolFor, reply } from './wire.mts';

export type Runner = (o: {
  port: number;
  model: string;
  prompt: string;
  cwd: string;
  signal: AbortSignal;
}) => Promise<string>;

export function localCli(
  port: number,
  profile: Profile,
  run: Runner,
  onMeasured: (c: Completion) => void,
): Provider {
  return async (prompt, tools, left, abort) => {
    if (tools || left < 1) throw Error('Requires single-turn text mode');
    const signal = AbortSignal.any([abort, AbortSignal.timeout(left)]);
    await metadata(port, profile, signal);
    const cwd = mkdtempSync(join(tmpdir(), 'teohe-harness-'));
    let capture: Completion | undefined;
    let count = 0;
    const proxy = createServer(async (req, res) => {
      if (req.method !== 'POST' || req.headers.origin || ++count !== 1) {
        res.writeHead(403).end();
        return;
      }
      try {
        const protocol = protocolFor(req.url);
        const chunks: Buffer[] = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 131072) throw Error('Unexpected request size');
          chunks.push(chunk);
        }
        const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const request = normalize(body, profile.model, prompt, cwd);
        const result = await fetch(address(port) + '/infer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
          signal,
          redirect: 'error',
        });
        if (!result.ok) throw Error('Local inference HTTP ' + result.status);
        const usage: unknown = await result.json();
        if (!record(usage) || typeof usage.text !== 'string') throw Error('Invalid inference');
        capture = validateCompletion(
          { request, usage, answer: usage.text.trim(), tools: [] },
          prompt,
          profile,
        );
        if (!capture.usage) throw Error('Missing token measurements');
        onMeasured(capture);
        reply(res, protocol, profile.model, capture.usage, record(body) && body.stream === true);
      } catch (error) {
        console.error(
          'CLI gateway rejected request',
          error instanceof Error ? error.name : 'invalid',
        );
        if (!res.headersSent) res.writeHead(400).end();
      }
    });
    try {
      proxy.listen(0, '127.0.0.1');
      await once(proxy, 'listening');
      const local = proxy.address();
      if (!local || typeof local === 'string') throw Error('Expected loopback address');
      const answer = await run({ port: local.port, model: profile.model, cwd, prompt, signal });
      if (count !== 1 || !capture || answer !== capture.answer)
        throw Error('CLI text differs from measured answer');
      return capture;
    } finally {
      proxy.close();
      proxy.closeAllConnections();
      rmSync(cwd, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
    }
  };
}
