import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type RequestListener } from 'node:http';
import { test } from 'node:test';
import {
  metadata,
  portable,
  validateCompletion,
  validateEngine,
  type Profile,
} from '../src/portable/adapter.mts';

// Synthetic wire examples only. The suite has no model weights and measures no AI performance.
const prompt = 'Synthetic protocol test only';
const profiles: Profile[] = ['fixture-alpha', 'fixture-beta'].map((model, i) => ({
  model,
  revision: 'model-' + i,
  tokenizerRevision: 'tokenizer-' + i,
  backend: 'transformers',
  sampling: 'greedy',
  thinking: false,
  context: 4096,
  maxOutput: i ? 64 : 96,
  files: { 'weights.safetensors': (i ? 'b' : 'a').repeat(64), 'tokenizer.json': '0'.repeat(64) },
}));
function fixture(profile: Profile) {
  const engine = {
    ...profile,
    toolExecution: false,
    concurrency: 1,
    probe: { valid: true, execution: false },
  };
  const request = {
    model: profile.model,
    messages: [
      { role: 'system', content: 'Synthetic fixture' },
      { role: 'user', content: prompt },
    ],
    tools: [],
  };
  const usage = {
    text: 'FIXTURE_OK\n',
    rendered:
      profile.model === 'fixture-alpha'
        ? '[INST] ' + prompt + ' [/INST]'
        : '<user>' + prompt + '</user><assistant>',
    input: 44,
    output: 2,
    outputIds: [19, 30],
    systemStandalone: 2,
    cacheRead: 0,
    toolDelta: 0,
    peakBytes: 1,
    freeBytes: 2,
    ttftMs: 1,
    decodeMs: 1,
    inferenceMs: 2,
    finish: 'stop',
  };
  return { engine, capture: { usage, request, answer: 'FIXTURE_OK', tools: [] } };
}

async function onLoopback(handler: RequestListener, check: (port: number) => Promise<void>) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    await check(addr.port);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

for (const profile of profiles) {
  const { engine, capture } = fixture(profile);
  test('synthetic pinned profile and replay contract ' + profile.model, () => {
    assert.deepEqual(validateEngine(engine, profile), engine);
    assert.deepEqual(validateCompletion(capture, prompt, profile), capture);
    for (const override of [
      { revision: 'changed' },
      { tokenizerRevision: 'different' },
      { model: 'swapped' },
      { files: {} },
      { files: { ...profile.files, extra: 'a'.repeat(64) } },
      { files: { ...profile.files, 'tokenizer.json': '1'.repeat(64) } },
      { concurrency: 2 },
      { thinking: true },
      { toolExecution: true },
      { context: 2048 },
      { maxOutput: 1 },
      { backend: 'unknown' },
      { sampling: 'sampled' },
      { probe: { valid: false, execution: false } },
    ])
      assert.throws(() => validateEngine({ ...engine, ...override }, profile));
    for (const bad of [
      { files: {} as Profile['files'] },
      { files: { x: 'no hash' } },
      { backend: 'unknown' },
      { maxOutput: 97 },
      { context: 32768 },
    ]) {
      assert.throws(() => validateEngine({ ...engine, ...bad }, { ...profile, ...bad }), /profile/);
    }
    for (const mismatch of [
      { answer: 'OTHER' },
      { tools: ['lookup'] },
      { usage: null },
      { request: { ...capture.request, model: 'different' } },
      { request: { ...capture.request, tools: [{ type: 'function' }] } },
    ])
      assert.throws(() => validateCompletion({ ...capture, ...mismatch }, prompt, profile));
    assert.throws(() => validateCompletion(capture, 'other prompt', profile));
    for (const patch of [
      { input: 4096 },
      { output: 3 },
      { outputIds: [0, -1] },
      { cacheRead: 23 },
      { toolDelta: 4 },
      { inferenceMs: -1 },
      { ttftMs: NaN },
      { rendered: '' },
      { finish: 'length' },
      { output: profile.maxOutput + 1, outputIds: Array(profile.maxOutput + 1).fill(1) },
    ])
      assert.throws(() =>
        validateCompletion({ ...capture, usage: { ...capture.usage, ...patch } }, prompt, profile),
      );
  });
  test(
    'synthetic metadata rejects unsupported operations before dispatch ' + profile.model,
    async () => {
      let requests = 0;
      await onLoopback(
        (req, res) => {
          requests++;
          if (req.url !== '/v1/meta') res.writeHead(400).end();
          else res.end(JSON.stringify(requests === 1 ? engine : { ...engine, model: 'swapped' }));
        },
        async (port) => {
          const provider = portable(port, profile);
          const signal = new AbortController().signal;
          await assert.rejects(provider(prompt, false, 10, AbortSignal.abort()), {
            name: 'AbortError',
          });
          await assert.rejects(provider(prompt, true, 5000, signal), /tools/);
          await assert.rejects(provider(prompt, false, 0, signal), /budget/);
          assert.equal(requests, 0);
          assert.deepEqual(await metadata(port, profile), engine);
          await assert.rejects(provider(prompt, false, 5000, signal), /metadata/);
          assert.equal(requests, 2);
        },
      );
    },
  );

  // Optional full wire contract with a caller-supplied Pi installation and a synthetic HTTP service.
  if (process.env.TEOHE_PI_JS) {
    test('synthetic loopback Pi text round trip ' + profile.model, async () => {
      const seen: string[] = [];
      await onLoopback(
        async (req, res) => {
          seen.push(String(req.url));
          if (req.url === '/v1/meta') {
            res.end(JSON.stringify(engine));
            return;
          }
          let body = '';
          req.setEncoding('utf8');
          for await (const chunk of req) body += chunk;
          const data = JSON.parse(body);
          const ok =
            data.model === profile.model &&
            data.messages[1].content === prompt &&
            data.tools.length === 0;
          res.writeHead(ok ? 200 : 400).end(JSON.stringify(capture.usage));
        },
        async (port) => {
          const answer = await portable(port, profile)(
            prompt,
            false,
            30000,
            new AbortController().signal,
          );
          assert.equal(answer.answer, capture.answer);
          assert.deepEqual(answer.usage, capture.usage);
          assert.deepEqual(seen, ['/v1/meta', '/v1/infer']);
          assert.deepEqual(validateCompletion(answer, prompt, profile), answer);
        },
      );
    });
  }
}

test('synthetic metadata timeout and HTTP failure produce no retry', async () => {
  let requests = 0;
  await onLoopback(
    (_, res) => {
      requests++;
      res.writeHead(503).end();
    },
    async (port) => {
      await assert.rejects(
        portable(port, profiles[0])(prompt, false, 5000, new AbortController().signal),
        /metadata/,
      );
      assert.equal(requests, 1);
    },
  );
  await onLoopback(
    () => {},
    async (port) => {
      await assert.rejects(
        portable(port, profiles[0])(prompt, false, 50, new AbortController().signal),
        { name: 'TimeoutError' },
      );
    },
  );
});
