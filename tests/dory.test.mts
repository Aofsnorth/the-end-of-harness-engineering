import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { completion, design, profile, validateRuntime } from '../src/dory.mts';
import { locked } from '../src/v8/design.mts';

test('Dory retains the original shuffled slots and covers the worst-case token reservation', () => {
  const plan = design();
  const v8 = locked();
  assert.deepEqual(plan.order, v8.order);
  assert.deepEqual(plan.limits, v8.limits);
  assert.deepEqual(plan.models, [profile.model]);
  assert.equal(plan.maxTokensPerModel, 63 * 4 * 4096);
  assert.equal(plan.maxCallsPerModel, 252);
  assert.deepEqual([...profile.loops].sort(), [1, 2, 3, 4]);
});

test('runtime must identify the pinned model and the effective depth of this block', () => {
  const { weights, source, revision, cache } = profile;
  const runtime = {
    weights,
    source,
    revision,
    cache,
    binary: 'a'.repeat(64),
    loops: 2,
    layers: 76,
    device: 'cpu',
    offloaded: 0,
  };
  validateRuntime(runtime, 2);
  assert.throws(() => validateRuntime(runtime, 1));
  for (const changed of [
    { layers: 52 },
    { weights: 'f'.repeat(64) },
    { source: 'wrong' },
    { cache: 'last_loop' },
    { offloaded: 2 },
  ])
    assert.throws(() => validateRuntime({ ...runtime, ...changed }, 2));
});

test('Dory uses the local endpoint, disables thinking and prompt cache, and checks model and usage', async () => {
  const plan = design();
  const inputs: unknown[] = [];
  const server = createServer(async (req, res) => {
    assert.equal(req.headers.authorization, undefined);
    assert.equal(req.url, '/v1/chat/completions');
    const parts: Buffer[] = [];
    for await (const chunk of req) parts.push(chunk);
    inputs.push(JSON.parse(Buffer.concat(parts).toString('utf8')));
    const n = inputs.length;
    const output = n === 3 ? 97 : 2;
    const message = {
      role: 'assistant',
      content: ' 0 ',
      reasoning_content: n === 4 ? 'unexpected' : undefined,
    };
    res.end(
      JSON.stringify({
        model: n === 2 ? 'other' : profile.model,
        usage: { prompt_tokens: 27, completion_tokens: output, total_tokens: 27 + output },
        choices: [{ message, finish_reason: 'stop' }],
      }),
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const addr = server.address();
    assert(addr && typeof addr !== 'string');
    const send = completion({ ...plan, maxCallsPerModel: 4 }, addr.port);
    const ask = () => send('system', 'task', AbortSignal.timeout(5000));
    const result = await ask();
    assert.equal(result.reply?.answer, '0');
    assert.deepEqual(inputs[0], {
      model: profile.model,
      messages: [
        { role: 'system', content: 'system' },
        { role: 'user', content: 'task' },
      ],
      temperature: 0,
      max_tokens: 96,
      stream: false,
      cache_prompt: false,
      chat_template_kwargs: { enable_thinking: false },
      seed: plan.seed,
    });
    for (const error of ['model-mismatch', 'context-limit', 'unexpected-thinking', 'study-limit'])
      assert.equal((await ask()).error, error);
    assert.equal(inputs.length, 4);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
