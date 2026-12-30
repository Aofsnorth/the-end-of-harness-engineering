// Exercise the entire adapter offline. Never write synthetic measurements to the study.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
test('synthetic HTTP → Pi + SoL-Pi → log → rescore and reject tampering', async () => {
  const model = 'fixture-test/model';
  const folder = mkdtempSync(join(tmpdir(), 'teohe-test-'));
  const file = join(folder, 'test.jsonl');
  let counter = 0,
    obs = 0;
  const server = createServer(async (req, res) => {
    if (req.url === '/v1/models') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ data: [{ id: model }] }));
      return;
    }
    if (req.url !== '/v1/chat/completions') {
      res.writeHead(404);
      res.end();
      return;
    }
    let input = '';
    for await (const c of req) input += c;
    const q = JSON.parse(input);
    counter++;
    if (
      q.tools?.some(
        (t: {
          function: {
            name: string;
          };
        }) => t.function.name === 'obs_recall',
      )
    )
      obs++;
    const text = JSON.stringify(q.messages);
    const answer = text.includes('Development test feedback')
      ? text.includes('pages')
        ? 'C'
        : 'B'
      : 'A';
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (const done of [false, true]) {
      const choice = {
        index: 0,
        delta: done ? {} : { role: 'assistant', content: answer },
        finish_reason: done ? 'stop' : null,
      };
      res.write(
        'data: ' +
          JSON.stringify({
            id: 'test',
            object: 'chat.completion.chunk',
            created: 1,
            model,
            choices: [choice],
          }) +
          '\n\n',
      );
    }
    res.end('data: [DONE]\n\n');
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const a = await run(process.execPath, [
      'cli.mts',
      'pilot',
      'sglang',
      String(address.port),
      model,
      file,
    ]);
    const b = await run(process.execPath, ['cli.mts', 'replay', file]);
    assert.ok(b.stdout.includes('SYNTHETIC FIXTURE'));
    assert.equal(a.stdout.slice(a.stdout.indexOf('[\n')), b.stdout.slice(b.stdout.indexOf('[\n')));
    assert.equal(counter, 11);
    assert.equal(obs, 8);
    const [m, ...rows] = readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    assert.equal(m.count, 9);
    assert.equal(rows.length, 9);
    assert.equal(rows.filter((r) => r.requests === 2).length, 2);
    rows[0].pass = !rows[0].pass;
    writeFileSync(file, [m, ...rows].map((r) => JSON.stringify(r)).join('\n') + '\n');
    await assert.rejects(run(process.execPath, ['cli.mts', 'replay', file]), /Skor tidak cocok/);
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(folder, { force: true, recursive: true });
  }
});
