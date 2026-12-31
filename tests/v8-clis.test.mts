import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { publicCliRequest, runCli, type Cli } from '../src/v8/clis.mts';

const model = process.env.TEOHE_TEST_CLI_MODEL ?? 'cbai/deepseek-v4.1-flash';
const prompt = 'Return a JavaScript expression that adds x and y. No prose or Markdown.';
const instruction =
  'You are evaluating a small code fix. Follow the user format. Return only your final answer.';

test('CLI relay rejects changed prompts, tool schemas, extra turns and unredacted host paths', async () => {
  const cwd = 'C:\\private\\test';
  const body = {
    model,
    messages: [
      { role: 'system', content: instruction + ' ' + cwd },
      { role: 'user', content: prompt },
    ],
  };
  const normalized = publicCliRequest(body, model, prompt, cwd);
  assert.equal(normalized.messages[0].content, instruction + ' /workspace');
  assert.equal(normalized.stream, false);
  assert.throws(() =>
    publicCliRequest({ ...body, tools: [{ name: 'shell' }] }, model, prompt, cwd),
  );
  assert.throws(() => publicCliRequest(body, model, 'different', cwd));
  assert.throws(() => publicCliRequest(body, 'different', prompt, cwd));
  assert.throws(() => publicCliRequest(body, model, prompt, 'D:\\unrelated'));
  assert.throws(() =>
    publicCliRequest(
      { ...body, messages: [...body.messages, body.messages[1]] },
      model,
      prompt,
      cwd,
    ),
  );
  await assert.rejects(runCli('deepseek', model, prompt, 0, 500), /Port/);
  await assert.rejects(runCli('minimax', model, prompt, 1, 0), /invalid-cli-request/);
});

// Requires installed, optional CLIs. The response is a protocol fixture only.
if (process.env.TEOHE_TEST_LOCAL_CLI === '1') {
  for (const arm of ['deepseek', 'minimax', 'opencode', 'claude'] as Cli[]) {
    test(arm + ' native CLI sends one normalized request and relays a fixture', async () => {
      const requests: {
        url: string | undefined;
        method: string | undefined;
        auth: boolean;
        body: string;
      }[] = [];
      const server = createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk);
        requests.push({
          url: req.url,
          method: req.method,
          auth: req.headers.authorization === 'Bearer offline-test',
          body: Buffer.concat(chunks).toString('utf8'),
        });
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(
          JSON.stringify({
            model,
            choices: [
              { index: 0, message: { role: 'assistant', content: 'x+y' }, finish_reason: 'stop' },
            ],
            usage: { prompt_tokens: 111, completion_tokens: 3, total_tokens: 114 },
          }),
        );
      });
      try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const addr = server.address();
        assert(addr && typeof addr === 'object');
        assert.equal(await runCli(arm, model, prompt, addr.port, 60000), 'x+y');
        assert.equal(requests.length, 1);
        assert.equal(requests[0].method, 'POST');
        assert.equal(requests[0].url, '/v1/chat/completions');
        assert(requests[0].auth);
        const data = JSON.parse(requests[0].body);
        assert.equal(data.model, model);
        assert.equal(data.stream, false);
        assert.equal(data.max_tokens, 96);
        assert.deepEqual(data.tools, []);
        assert.equal(data.messages.length, 2);
        assert.equal(data.messages[0].role, 'system');
        assert(data.messages[0].content.includes(instruction));
        assert.deepEqual(data.messages[1], { role: 'user', content: prompt });
        assert(!requests[0].body.toLowerCase().includes('teohe-v8-'));
      } finally {
        server.close();
        server.closeAllConnections();
      }
    });
  }
}
