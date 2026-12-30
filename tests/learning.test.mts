import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { record, type Provider } from '../src/bridge.mts';
import { learning } from '../src/learning.mts';
import { execute } from '../src/learning/execute.mts';
import { Journal } from '../src/learning/journal.mts';
import { protocol, streamTask } from '../src/learning/protocol.mts';
import { sha } from '../src/manifest.mts';
import { inspect } from '../src/sandbox.mts';
import { byId } from '../src/problems.mts';

// Scripted control flow, with real sessions and Wasm tests. Not model evidence.
const provider: Provider = async (prompt) => {
  const answer = prompt.includes('Change the strategy')
    ? 'revise solve'
    : prompt.includes('Revise the reusable')
      ? 'solve boundaries # check sign'
      : prompt.includes('Independently review')
        ? 'CLEAN'
        : 'x+y';
  return { answer, usage: null, request: null, tools: [] };
};

test('a missing or damaged sidecar and a synthetic learning header fail offline verification', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'teohe-example-'));
  try {
    const file = join(directory, 'fixture.jsonl');
    const body = JSON.stringify({ schema: 'TEOHE-learning-1', source: 'synthetic' });
    writeFileSync(file, body);
    await assert.rejects(learning(['replay', file]), /ENOENT/);
    writeFileSync(`${file}.sha256`, sha('modified'));
    await assert.rejects(learning(['replay', file]), /checksum/);
    writeFileSync(`${file}.sha256`, sha(body));
    await assert.rejects(learning(['replay', file]), /Unexpected learning archive/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('all local stream cases fail before and pass after a trusted test edit', () => {
  const checks = new Map([
    ['magnitude-development', 'Math.abs(x)+Math.abs(y)'],
    ['magnitude-validation', 'Math.abs(x+y)'],
    ['magnitude-anchor', 'Math.max(Math.abs(x),Math.abs(y))'],
    ['magnitude-probe', 'Math.min(Math.abs(x),Math.abs(y))'],
    ['polynomial-development', 'x*x+y*y'],
    ['polynomial-validation', '(x+y)*(x+y)'],
    ['polynomial-anchor', '(x-y)*(x-y)'],
    ['polynomial-probe', 'x*x-y*y'],
  ]);
  for (const [id, edit] of checks) {
    const task = streamTask(id);
    assert.notEqual(inspect(task, task.original), '');
    assert.equal(inspect(task, edit), '');
  }
});

async function collect(mode: string, mock = provider) {
  const rows: unknown[] = [];
  const plan = protocol(mode);
  const journal = new Journal({ provider: mock, append: (row) => rows.push(row) }, true);
  const summary = await execute(journal, plan);
  return { rows: JSON.parse(JSON.stringify(rows)) as unknown[], plan, summary };
}

test('all learning paths replay under the real controller, and no final grades enter training', async () => {
  const { rows, plan, summary } = await collect('all');
  const replay = await execute(new Journal({ rows }, true), plan);
  assert.deepEqual(replay, summary);
  const blocks = rows.filter(record).filter((row) => typeof row.label === 'string');
  assert.equal(
    blocks.filter((row) => String(row.label).endsWith('.frozen')).length,
    plan.order.length,
  );
  for (const row of blocks) {
    const trace = JSON.stringify(row.traces);
    assert.equal(trace.includes('"kind":"score"'), String(row.label).endsWith('.frozen'));
    assert.doesNotMatch(trace, /midpoint/);
  }
  const streams = rows.filter(record).filter((row) => row.evidence);
  assert.equal(streams.length, 2);
  assert.match(JSON.stringify(streams[0]), /"history":\[\{"taskId":"magnitude-development"/);
  assert.match(JSON.stringify(streams[1]), /"history":\[\{"taskId":"polynomial-development"/);
  assert.equal(summary.completeUsage, false);
  assert.equal(summary.usd, null);
});

test('real replay refuses synthetic captures, tampered records, reordering and truncation', async () => {
  const { rows, plan, summary } = await collect('router');
  assert.equal(summary.calls, 4);
  await assert.rejects(execute(new Journal({ rows }, false), plan), /Model answer mismatch/);
  await assert.rejects(execute(new Journal({ rows: rows.slice(1) }, true), plan));
  await assert.rejects(execute(new Journal({ rows: rows.slice(0, -1) }, true), plan));
  await assert.rejects(execute(new Journal({ rows: [...rows, {}] }, true), plan));
  const first = rows[0];
  assert.ok(record(first));
  first.calls = 123;
  await assert.rejects(execute(new Journal({ rows }, true), plan), /mismatch/);
});

test('training failure is charged, journalled and blocks dependent inference', async () => {
  const { rows, plan, summary } = await collect('rl', async () => {
    throw new Error('unavailable');
  });
  assert.equal(summary.errors, 1);
  assert.equal(summary.calls, 1);
  assert.equal(summary.completeUsage, false);
  assert.match(JSON.stringify(rows), /training failed/);
  assert.doesNotMatch(JSON.stringify(rows), /frozen/);
  assert.deepEqual(await execute(new Journal({ rows }, true), plan), summary);
});

test('development guard rejects held-out input and the CLI rejects malformed plans before I/O', async () => {
  const journal = new Journal({ provider, append: () => {} }, true);
  await assert.rejects(
    journal.develop('bad', [byId('midpoint')], async () => false),
    /Development only/,
  );
  await assert.rejects(learning(['live', '../bad', 'b3']), /learn live/);
  await assert.rejects(learning(['live', 'ok', 'unknown']), /Unknown learning mode/);
});
