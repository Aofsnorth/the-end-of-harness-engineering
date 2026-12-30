import { readArchive } from '../src/study.mts';
import { matched } from '../src/matched.mts';
import { stats } from '../src/statistics.mts';
import assert from 'node:assert/strict';
import test from 'node:test';

test('matched study replays full schedule with identical selection inputs and feedback', async () => {
  const { rows } = await readArchive('data/raw/matched-lfm3.jsonl');
  assert.equal(rows.length, 18);
  const result = matched(rows);
  assert.equal(result.aligned, 6);
  assert.equal(result.exposed, 2);
  assert.equal(result.changed, 2);
  assert.deepEqual(
    result.pairs.filter((p) => p.received).map((p) => [p.task, p.delta]),
    [
      ['sheets', -1],
      ['sheets', -1],
    ],
  );
  assert.deepEqual(
    stats(rows).byArm.map((r) => [r.arm, r.requests, r.passed]),
    [
      ['retryPlain', 12, 4],
      ['shadowPlain', 18, 4],
      ['templatePlain', 18, 2],
    ],
  );
  assert.throws(() => matched(rows.slice(1)), /matched/);
  assert.throws(() => matched([...rows, rows[0]]), /matched/);
  assert.deepEqual(matched([...rows].reverse()).pairs.reverse(), result.pairs);
  const changed = structuredClone(rows);
  const replay = changed.find((r) => r.task === 'sheets' && r.arm === 'shadowPlain');
  assert.ok(replay);
  replay.result.error = 'timeout';
  const partial = matched(changed);
  assert.equal(partial.aligned, 5);
  assert.equal(partial.exposed, 1);
  assert.equal(partial.pairs.length, 6);
});
