import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha } from '../src/manifest.mts';
import { inspect } from '../src/sandbox.mts';
import { checkSources } from '../src/quix/provenance.mts';
import { privatePass, sublist } from '../src/quix/sublist.mts';
import { protocol, replay, verifyRows } from '../src/quix/archive.mts';
import { quixTrial } from '../src/quix/trial.mts';
import { quix } from '../src/quix/index.mts';

// Independently derived from the empty-suffix invariant. No upstream solutions or tests.
const patch = 'Math.max(0,x+y)';

test('QuixBugs provenance requires both exact defective input and license', () => {
  const upstream = checkSources();
  assert.equal(upstream.license, 'MIT');
  const dir = mkdtempSync(join(tmpdir(), 'teohe-quix-'));
  try {
    assert.throws(() => checkSources(dir), /ENOENT/);
    for (const f of upstream.files) copyFileSync(join('data', 'quix', f.path), join(dir, f.path));
    assert.deepEqual(checkSources(dir), upstream);
    writeFileSync(join(dir, 'max_sublist_sum.py'), 'corrupt');
    assert.throws(() => checkSources(dir), /checksum/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('JS suffix update fails before patch, passes twice and rejects an overfit patch', () => {
  for (let i = 0; i < 2; i++) {
    assert.notEqual(inspect(sublist, sublist.original), '');
    assert.equal(privatePass(sublist.original), false);
    assert.equal(inspect(sublist, patch), '');
    assert.equal(privatePass(patch), true);
  }
  const overfit = 'Math.min(5,Math.max(0,x+y))';
  assert.equal(inspect(sublist, overfit), '');
  assert.equal(privatePass(overfit), false);
  assert.equal(privatePass('process.exit()'), false);
});

test('synthetic QuixBugs trial replays in order offline, requires fixture marking, detects score edits', async () => {
  const plan = protocol(['pi', 'retry']);
  assert.deepEqual(plan, protocol(['pi', 'retry']));
  assert.throws(() => protocol(['pi', 'pi']));
  assert.throws(() => protocol(['unregistered']));
  const rows = [];
  for (const id of plan.order) {
    let n = 0;
    rows.push(
      await quixTrial(id, {
        fixture: true,
        provider: async (prompt) => {
          assert.doesNotMatch(prompt, /101|privatePass|sublist\.py/);
          return {
            answer: ++n === 1 ? sublist.original : patch,
            usage: null,
            request: null,
            tools: [],
          };
        },
      }),
    );
  }
  const results = await verifyRows(plan, rows, true);
  assert.equal(results.find((r) => r.arm === 'pi')?.pass, false);
  assert.equal(results.find((r) => r.arm === 'retry')?.pass, true);
  assert.ok(results.every((r) => r.tokens === null));
  await assert.rejects(verifyRows(plan, rows), /mismatch/);
  await assert.rejects(verifyRows(plan, rows.slice(1), true), /Incomplete/);
  await assert.rejects(verifyRows(plan, [...rows].reverse(), true), /order/);
  const change = structuredClone(rows);
  change[0].events[0].kind = 'other';
  await assert.rejects(verifyRows(plan, change, true), /Trace/);
  rows[0].result.pass = !rows[0].result.pass;
  await assert.rejects(verifyRows(plan, rows, true), /mismatch/);
});

test('QuixBugs logs failed provider calls and rejects invalid archives before replay', async () => {
  const failed = await quixTrial('pi', {
    provider: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(failed.result.error, 'provider');
  assert.equal(failed.result.dispatched, 1);
  assert.equal(failed.result.completed, 0);
  assert.equal(failed.result.pass, false);
  await verifyRows(protocol(['pi']), [failed]);
  await assert.rejects(quix(['live', '../outside']), /Invalid/);
  await assert.rejects(quix(['live', 'name', '0', 'pi,pi']), /Invalid/);
  const dir = mkdtempSync(join(tmpdir(), 'teohe-archive-'));
  try {
    const file = join(dir, 'fixture.jsonl');
    const text = JSON.stringify({ source: 'synthetic-fixture' }) + '\n';
    writeFileSync(file, text);
    writeFileSync(file + '.sha256', 'corrupt');
    await assert.rejects(replay(file), /checksum/);
    writeFileSync(file + '.sha256', sha(text));
    await assert.rejects(replay(file), /manifest/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
