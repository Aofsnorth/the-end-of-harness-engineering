import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyPlan } from '../src/supplement/plan.mts';
import { comparePi } from '../src/supplement/compare.mts';
import { analyzeSupplement } from '../src/supplement/analysis.mts';
import { readOneShot } from '../src/supplement/one-shot.mts';
import { readTransfer } from '../src/transfer/study.mts';
import { primary } from '../src/transfer/protocol.mts';

test('Nanbeige stays outside the original two-model study and uses its own locked loader', () => {
  const plan = verifyPlan();
  assert.ok(!primary.includes(plan.key));
  assert.equal(plan.profile.model, 'Nanbeige/Nanbeige4.3-3B');
  assert.equal(plan.profile.thinking, false);
  assert.equal(plan.profile.maxOutput, 96);
  assert.equal(plan.order.length, 12);
  assert.equal(new Set(plan.order).size, 12);
  assert.deepEqual(plan.blocks, ['pi', 'transfer']);
});

test('the real supplemental archives reproduce every row and paired difference', async () => {
  const report = await analyzeSupplement();
  const { study, ledger } = report;
  assert.equal(ledger.length, 60);
  assert.equal(new Set(ledger.map((r) => [r[1], r[3]].join('/'))).size, 60);
  assert.equal(study.groups.length, 5);
  const [pi, retry, formatted, v4, search] = study.groups;
  assert.equal(pi.calls, 12);
  assert.equal(pi.checks, 0);
  assert.equal(search.calls, 0);
  for (const [ref, paired] of [
    [pi, study.vsPi],
    [retry, study.vsRetry],
    [formatted, study.vsFormat],
    [search, study.vsSearch],
  ] as const) {
    assert.equal(paired.wins + paired.losses + paired.ties, 12);
    assert.equal(paired.wins - paired.losses, v4.passed - ref.passed);
  }
  assert.ok(report.text.includes('Pi satu panggilan'));
  assert.ok(report.slide.includes('NF4'));
  const direct = await readOneShot('data/supplement/nanbeige-pi.jsonl');
  const work = await readTransfer('data/supplement/nanbeige.jsonl');
  assert.deepEqual(comparePi(direct.rows, work.rows).vsPi, study.vsPi);
  assert.throws(() => comparePi(direct.rows.slice(1), work.rows), /Missing Pi/);
  assert.throws(() => comparePi([...direct.rows.slice(1), direct.rows[1]], work.rows), /Unpaired/);
});
