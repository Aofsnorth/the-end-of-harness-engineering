import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readBatch, verifyBatch } from '../src/batch.mts';

const path = 'data/raw/batch-lfm3.jsonl';
const lines = readFileSync(path, 'utf8').trim().split('\n');
test('batch throughput counts all streams once, decode excludes their first token', () => {
  const { groups, warmupValid } = readBatch(path);
  assert.equal(warmupValid, 7);
  assert.deepEqual(
    groups.map((x) => [x.width, x.sequences, x.valid, x.tokens]),
    [
      [1, 3, 3, 54],
      [2, 6, 6, 108],
      [4, 12, 12, 216],
    ],
  );
  const four = groups[2];
  const sum = 1207.817 + 1379.997 + 1385.705;
  assert.equal(four.aggregateTps, 216000 / sum);
  assert.ok(
    Math.abs(four.perStreamDecodeTps - 204000 / (4 * (sum - 95.228 - 89.816 - 110.256))) < 1e-8,
  );
  const copy = [...lines];
  const warm = JSON.parse(copy[1]);
  warm.totalMs = 100000;
  copy[1] = JSON.stringify(warm);
  assert.deepEqual(verifyBatch(copy.join('\n')).groups, groups);
});

test('invalid measurements fail audit, XML failure remains in the denominator', () => {
  const changed = (patch: Record<string, unknown>) => {
    const copy = [...lines];
    copy[4] = JSON.stringify({ ...JSON.parse(copy[4]), ...patch });
    return verifyBatch(copy.join('\n'));
  };
  assert.throws(() => verifyBatch(lines.slice(0, -1).join('\n')), /schedule/);
  for (const patch of [
    { ttftMs: -1 },
    { totalMs: 2 },
    { block: 0 },
    { width: 2 },
    { rows: [] },
    { input: 1 },
  ])
    assert.throws(() => changed(patch));
  const { rows } = JSON.parse(lines[4]);
  rows[0].text = 'wrong';
  const [failed] = changed({ rows }).groups;
  assert.equal(failed.valid, 2);
  assert.equal(failed.sequences, 3);
  rows[0].ids.push(0);
  assert.throws(() => changed({ rows }), /tokens/);
});
