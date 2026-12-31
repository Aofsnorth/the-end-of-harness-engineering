import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { ompRequest, ompVersion, runOmp } from '../src/v8/omp.mts';

const prompt = 'Return one JS expression.\nAdd x to y.';
const instruction =
  'You are evaluating a small code fix. Follow the user format. Return only your final answer.';

test('OMP sanitizes host details, retains native policy, and refuses tools or extra messages', async () => {
  const cwd = 'C:\\Users\\private\\workspace';
  const system = { role: 'system', content: 'Native instructions\n- OS: win32 10\n- Arch: x64' };
  const reminder =
    "<system-reminder>\nToday: 2026-12-31; current working directory: 'C:/Users/private/workspace'. Do not repeat this information in your reply.\n</system-reminder>";
  const user = {
    role: 'user',
    content: [
      { type: 'text', text: reminder },
      { type: 'text', text: prompt },
    ],
  };
  const body = {
    model: 'unit/test',
    stream: true,
    max_completion_tokens: 96,
    messages: [system, { role: 'system', content: instruction }, user],
  };
  const normalize = (value: unknown) => ompRequest(value, body.model, prompt, cwd);
  const clean = normalize(body);
  assert.equal(clean.messages[1].content, prompt);
  assert.match(clean.messages[0].content, /Native instructions/);
  assert.match(clean.messages[0].content, /\/workspace/);
  assert.doesNotMatch(clean.messages[0].content, /private|x64|win32/i);
  assert.throws(() => normalize({ ...body, tools: [{ name: 'shell' }] }));
  assert.throws(() => normalize({ ...body, messages: [...body.messages, user] }));
  assert.throws(() =>
    normalize({
      ...body,
      messages: [{ role: 'system', content: 'C:/Users/unrelated' }, ...body.messages],
    }),
  );
  assert.throws(() => ompRequest(body, body.model, 'changed', cwd));
  assert.throws(() => ompRequest(body, body.model, prompt, 'other'));
  await assert.rejects(runOmp(body.model, prompt, 0, 500), /Port/);
  await assert.rejects(runOmp('--unsafe', prompt, 1234, 500), /invalid-omp-request/);
});

// Opt in only on machines with the CLI installed. No model or API key is used.
if (process.env.TEOHE_TEST_LOCAL_CLI === '1') {
  for (const model of [
    'cbai/deepseek-v4.1-flash',
    'qd/mmodel_latest',
    'Qwen/Qwen2.5-Coder-0.5B-Instruct',
  ]) {
    test('native OMP loopback fixture ' + model, async () => {
      assert.equal(await ompVersion(), '19.9.0');
      const requests: { url: string | undefined; auth: string | undefined; body: string }[] = [];
      const server = createServer(async (req, res) => {
        let body = '';
        for await (const part of req) body += part;
        requests.push({ url: req.url, auth: req.headers.authorization, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            model,
            choices: [
              { index: 0, message: { role: 'assistant', content: 'x+y' }, finish_reason: 'stop' },
            ],
            usage: { prompt_tokens: 100, completion_tokens: 3, total_tokens: 103 },
          }),
        );
      });
      server.listen(0, '127.0.0.1');
      try {
        await once(server, 'listening');
        const addr = server.address();
        assert(addr && typeof addr !== 'string');
        assert.equal(await runOmp(model, prompt, addr.port, 30000), 'x+y');
        assert.equal(requests.length, 1);
        assert.equal(requests[0].url, '/v1/chat/completions');
        assert.equal(requests[0].auth, 'Bearer offline-test');
        const sent = JSON.parse(requests[0].body);
        assert.equal(sent.model, model);
        assert.equal(sent.stream, false);
        assert.equal(sent.max_tokens, 96);
        assert.deepEqual(sent.tools, []);
        assert.equal(sent.messages.length, 2);
        assert.deepEqual(sent.messages[1], { role: 'user', content: prompt });
        assert(sent.messages[0].content.includes(instruction));
        assert.match(sent.messages[0].content, /omp's trusted coding assistant/);
        assert.doesNotMatch(sent.messages[0].content, /teohe-omp-|\b[a-z]:[\\/]|win32 10\.0/i);
      } finally {
        server.close();
        server.closeAllConnections();
      }
    });
  }
}
