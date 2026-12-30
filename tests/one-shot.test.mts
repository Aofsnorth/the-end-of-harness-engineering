import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { Provider } from '../src/bridge.mts';
import { sha } from '../src/manifest.mts';
import { oneShot, oneShotPlan, playOneShot, readOneShot } from '../src/supplement/one-shot.mts';
import { transfer } from '../src/transfer/problems.mts';
import { frozen } from '../src/transfer/protocol.mts';
import { limits } from '../src/transfer/trial.mts';

// Protocol fixtures only. Never publish synthetic answers as benchmark evidence.
const plan = oneShotPlan('lfm3');
const engine = {
  ...plan.profile,
  concurrency: 1,
  toolExecution: false,
  probe: { valid: true, execution: false },
};
const header = {
  ...plan,
  engine,
  source: 'local-inference',
  pi: { version: '1.12.0' },
  policy: { pack: 'disabled', toolsExecuted: 0 },
  sources: { 'src/supplement/one-shot.mts': plan.implementation },
};

function fixture(answer: string): Provider {
  return async (prompt, sol, left) => {
    assert.equal(sol, false);
    assert.ok(left > 0 && left <= limits.ms - limits.reserveMs);
    return {
      answer,
      tools: [],
      request: {
        model: plan.profile.model,
        tools: [],
        messages: [
          { role: 'system', content: 'Synthetic fixture' },
          { role: 'user', content: prompt },
        ],
      },
      usage: {
        text: answer,
        rendered: 'Synthetic fixture ' + prompt,
        input: 50,
        output: 1,
        outputIds: [1],
        toolDelta: 0,
        systemStandalone: 2,
        cacheRead: 0,
        ttftMs: 1,
        decodeMs: 0,
        inferenceMs: 1,
        peakBytes: 0,
        freeBytes: 1,
        finish: 'stop',
      },
    };
  };
}

test('one-shot uses a single raw answer and the unmodified transfer grader', async () => {
  const { profile, order } = plan;
  assert.deepEqual(order, [...new Set(frozen().order.map((s) => s.task))]);
  assert.equal(order.length, 12);
  assert.deepEqual(plan.limits, limits);
  const prompt = transfer.find((t) => t.id === 'fence')?.prompt;
  for (const answer of ['2*(x+y)', '2*(x+y)\nextra', 'x+y']) {
    const row = await playOneShot('fence', profile, { provider: fixture(answer) });
    assert.equal(row.result.pass, answer === '2*(x+y)');
    assert.equal(row.result.error, null);
    assert.equal(row.result.checks, 0);
    assert.equal(row.result.calls, 1);
    assert.equal(row.result.input, 50);
    assert.equal(row.result.output, 1);
    assert.deepEqual(
      row.events.filter((e) => e.kind === 'dispatch'),
      [{ kind: 'dispatch', data: { role: 'worker', prompt } }],
    );
    assert.deepEqual(await playOneShot('fence', profile, { events: row.events }), row);
  }
});

test('one-shot counts service errors and enforces the total time cap in replay', async () => {
  const row = await playOneShot('fence', plan.profile, {
    provider: async () => {
      throw Error('fixture failure');
    },
  });
  assert.equal(row.result.error, 'provider');
  assert.equal(row.result.pass, false);
  assert.equal(row.result.input, null);
  assert.equal(row.result.calls, 1);
  assert.deepEqual(await playOneShot('fence', plan.profile, { events: row.events }), row);
  const good = await playOneShot('fence', plan.profile, { provider: fixture('2*(x+y)') });
  const late = structuredClone(good.events);
  late[late.length - 2].data = limits.ms + 1;
  await assert.rejects(playOneShot('fence', plan.profile, { events: late }), /score/);
  await assert.rejects(oneShot(['live', plan.key, '../unsafe', '50']), /one-shot live/);
});

test('synthetic one-shot archive replays offline and detects tampering after rehashing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'teohe-synthetic-one-shot-'));
  const path = join(dir, 'fixture.jsonl');
  try {
    const rows = await Promise.all(
      plan.order.map((task) =>
        playOneShot(task, plan.profile, { provider: fixture('fixture text') }),
      ),
    );
    const write = (meta: unknown, trials: unknown[]) => {
      const text = [meta, ...trials].map((x) => JSON.stringify(x)).join('\n') + '\n';
      writeFileSync(path, text);
      writeFileSync(path + '.sha256', sha(text));
    };
    write(header, rows);
    assert.deepEqual((await readOneShot(path)).rows, rows);
    writeFileSync(path + '.sha256', '0'.repeat(64));
    await assert.rejects(readOneShot(path), /checksum/);
    for (const change of [
      { schema: 'changed' },
      { policy: { pack: 'enabled' } },
      { evaluator: 'changed' },
      { limits: { ...limits, calls: 5 } },
      { engine: { ...engine, revision: 'changed' } },
      { engine: { ...engine, files: {} } },
    ]) {
      write({ ...header, ...change }, rows);
      await assert.rejects(readOneShot(path), /manifest|metadata/);
    }
    const [first, ...rest] = rows;
    for (const trials of [
      rest,
      [...rows].reverse(),
      [{ ...first, result: { ...first.result, pass: true } }, ...rest],
      [{ ...first, arm: 'retry4' }, ...rest],
      [{ ...first, events: [...first.events, first.events[0]] }, ...rest],
      [
        {
          ...first,
          events: first.events.map((e) => (e.kind === 'completion' ? { ...e, data: {} } : e)),
        },
        ...rest,
      ],
    ]) {
      write(header, trials);
      await assert.rejects(readOneShot(path));
    }
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
