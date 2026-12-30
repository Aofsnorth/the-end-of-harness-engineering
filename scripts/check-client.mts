// This synthetic contract test must never be used as an inference record.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { client } from '../src/harness/live.mts';
import { localCli } from '../src/harness/transport.mts';
import { profileFor } from '../src/transfer/protocol.mts';

const profile = profileFor('nanbeige');
const prompt = 'Reply with the single word OK.';
for (const name of process.argv.slice(2)) {
  const tool = await client(name);
  const seen: string[] = [];
  const server = createServer(async (req, res) => {
    seen.push(String(req.url));
    if (req.url === '/v1/meta') {
      res.end(
        JSON.stringify({
          ...profile,
          concurrency: 1,
          toolExecution: false,
          probe: { valid: true, execution: false },
          effectiveMode: 'greedy_search',
        }),
      );
      return;
    }
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) raw += chunk;
    const { messages, model, tools } = JSON.parse(raw);
    assert.equal(messages[1].content, prompt);
    assert.equal(model, profile.model);
    assert.deepEqual(tools, []);
    console.log(
      name,
      'system chars',
      messages[0].content.length,
      'shared instruction',
      messages[0].content.includes('You are evaluating a small code fix.'),
    );
    res.end(
      JSON.stringify({
        text: 'OK',
        rendered: 'synthetic',
        input: 25,
        output: 1,
        outputIds: [4],
        systemStandalone: 10,
        toolDelta: 0,
        cacheRead: 0,
        peakBytes: 0,
        freeBytes: 0,
        ttftMs: 0,
        decodeMs: 0,
        inferenceMs: 0,
        finish: 'stop',
      }),
    );
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    let measured = 0;
    const response = await localCli(address.port, profile, tool.run, () => {
      measured++;
    })(prompt, false, 45000, AbortSignal.timeout(45000));
    assert.equal(response.answer, 'OK');
    assert.deepEqual(seen, ['/v1/meta', '/v1/infer']);
    assert.equal(measured, 1);
    console.log(await tool.version(), 'synthetic roundtrip confirmed');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
