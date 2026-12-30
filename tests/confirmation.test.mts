import test from 'node:test';
import assert from 'node:assert/strict';
import { exactPaired } from '../src/confirmation/compare.mts';
import { arms, protocol } from '../src/confirmation/protocol.mts';
import { usesPack } from '../src/strategies.mts';

test('one randomized block contains all 36 arms and uses no extension', () => {
  const plan = protocol();
  assert.equal(plan.order.length, 36);
  assert.equal(plan.limits.calls, 4);
  assert.equal(plan.limits.tokens, 16384);
  assert.deepEqual(plan, protocol());
  for (const task of plan.design.tasks) {
    assert.deepEqual(
      plan.order
        .filter((r) => r.task === task)
        .map((r) => r.arm)
        .sort(),
      [...arms].sort(),
    );
  }
  assert.ok(arms.every((arm) => !usesPack(arm)));
});
test('exact paired diagnostic excludes ties, is symmetric and guards a degenerate sample', () => {
  assert.equal(exactPaired(0, 0), null);
  assert.equal(exactPaired(4, 0), 0.125);
  assert.equal(exactPaired(0, 6), 0.03125);
  assert.equal(exactPaired(4, 1), 0.375);
  assert.equal(exactPaired(6, 6), 1);
  assert.throws(() => exactPaired(-1, 3));
  assert.throws(() => exactPaired(8, 5));
});
