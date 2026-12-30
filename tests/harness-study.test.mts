import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileHash } from '../src/manifest.mts';
import { matrix, matrixPath } from '../src/harness/matrix.mts';
import { harnessReport } from '../src/harness/report.mts';
import { summarize } from '../src/harness/stats.mts';
import { runSlot, verifyHarness } from '../src/harness/study.mts';
import { transfer } from '../src/transfer/problems.mts';

test('all eight configurations were paired once per task before inference', () => {
  const plan = matrix();
  assert.equal(
    fileHash(matrixPath),
    '064d4c4366c71a8d1391426c917f04c266cc88b78789b2ec4d80720744f58787',
  );
  assert.equal(plan.order.length, 96);
  assert.equal(new Set(plan.order.map((s) => s.task + '/' + s.method)).size, 96);
  assert.equal(plan.methods.length, 8);
  assert.equal(plan.clients.length, 4);
});

test('a rejected CLI turn cannot turn its metered usage into a pass', async () => {
  const { profile } = matrix();
  const { id: task, prompt } = transfer[0];
  const slot = { method: 'opencode' as const, task };
  const row = await runSlot(slot, profile, {
    provider: async () => {
      throw Error('Synthetic provider failure');
    },
    receipt: () => ({
      answer: 'fixture',
      tools: [],
      request: {
        model: profile.model,
        tools: [],
        messages: [
          { role: 'system', content: 'fixture' },
          { role: 'user', content: prompt },
        ],
      },
      usage: {
        text: 'fixture',
        rendered: 'fixture',
        input: 14,
        output: 96,
        outputIds: Array(96).fill(7),
        toolDelta: 0,
        cacheRead: 0,
        peakBytes: 0,
        freeBytes: 0,
        systemStandalone: 2,
        inferenceMs: 12,
        ttftMs: 4,
        decodeMs: 8,
        finish: 'length',
      },
    }),
  });
  assert.equal(row.result.error, 'provider');
  assert.equal(row.result.pass, false);
  assert.equal(row.unreturned?.usage?.output, 96);
  assert.deepEqual(
    await runSlot(slot, profile, { events: row.events, unreturned: row.unreturned }),
    row,
  );
  await assert.rejects(
    runSlot({ method: 'pi', task }, profile, { events: row.events, unreturned: row.unreturned }),
  );
});

test('real eight-way study verifies raw rows, per-success costs and totals', async () => {
  const { summary, ledger, text, overview } = await harnessReport();
  assert.equal(overview.match(/class="measure-row/g)?.length, 16);
  assert.doesNotMatch(overview, /NaN|Infinity|undefined/);
  assert.equal(ledger.length, 96);
  assert.equal(summary.contrasts.length, 7);
  assert.equal(summary.formatting.length, 5);
  for (const group of summary.formatting) {
    assert.equal(group.original, summary.groups.find((g) => g.method === group.method)?.passed);
    assert.equal(group.formatted, group.original + group.restored.length);
    assert.ok(group.formatted <= 12);
  }
  for (const g of summary.groups) {
    const f = summary.failures.find((item) => item.method === g.method);
    assert.ok(f);
    assert.equal(g.passed + f.service + f.syntax + f.public + f.private, 12);
    assert.equal(g.errors, f.service);
    assert.equal(g.n, 12);
    assert.equal(g.msPerPass, g.passed ? g.ms / g.passed : null);
    assert.equal(g.tokensPerPass, g.passed && g.tokens !== null ? g.tokens / g.passed : null);
    assert.equal(summary.pairs.filter((r) => r.passed[g.method]).length, g.passed);
    assert.ok(g.calls <= 12 * 4);
    if (g.method === 'pi' || matrix().clients.some((k) => k === g.method))
      assert.equal(g.calls, 12);
  }
  for (const name of ['Claude Code', 'DeepSeek Harness', 'MiniMax Code', 'OpenCode'])
    assert.ok(text.includes(name));
});

test('audit refuses changed schedule, version, score, decoding mode and dropped trial', async () => {
  const raw = readFileSync('data/supplement/cli-nanbeige.jsonl', 'utf8').trimEnd();
  const [head, line, ...rows] = raw.split('\n');
  for (const change of [
    { versions: {} },
    { engine: { ...JSON.parse(head).engine, effectiveMode: 'sample' } },
    { plan: { ...JSON.parse(head).plan, order: [] } },
  ]) {
    await assert.rejects(
      verifyHarness([JSON.stringify({ ...JSON.parse(head), ...change }), line, ...rows].join('\n')),
    );
  }
  const first = JSON.parse(line);
  first.result.pass = !first.result.pass;
  await assert.rejects(verifyHarness([head, JSON.stringify(first), ...rows].join('\n')));
  await assert.rejects(verifyHarness([head, ...rows].join('\n')));
  assert.throws(() => summarize([], matrix().methods), /Incomplete/);
});
