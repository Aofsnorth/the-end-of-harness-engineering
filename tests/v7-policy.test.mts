import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repairLimit } from '../src/transfer/strategies.mts';
import {
  maxInitialChecks,
  policy,
  propose,
  selectPolicy,
  type Observation,
} from '../src/v7/policy.mts';

// Synthetic outcomes test decisions only. They are never used to benchmark a model.
const parent = { initialChecks: 16 };
const candidate = { initialChecks: 32 };
const thresholds = { timeTolerance: 0.1, tokenTolerance: 0 };
const example: Observation = {
  task: 'a',
  split: 'validation',
  passed: true,
  calls: 1,
  tokens: 100,
  ms: 100,
  error: null,
};

test('V7 policies accept only a bounded scalar, with the same repair ceiling as V6', () => {
  assert.equal(maxInitialChecks, repairLimit);
  for (const initialChecks of [0, 16, repairLimit]) {
    const p = policy({ initialChecks });
    assert.deepEqual(p, { initialChecks });
    assert.ok(Object.isFrozen(p));
  }
  for (const value of [null, {}, -1, 1.5, repairLimit + 1, NaN, '16', Infinity]) {
    assert.throws(() => policy({ initialChecks: value }));
  }
  assert.throws(() => policy({ ...candidate, task: 'a' }));
});

test('V7 proposer reads development counters without using the model or task name', () => {
  const dev = { ...example, split: 'development' as const };
  const local = { ...dev, task: 'b', calls: 0, tokens: 0 };
  const options = [48, 32, 16];
  assert.deepEqual(propose(parent, [dev, local], options), candidate);
  assert.deepEqual(propose(parent, [{ ...dev, task: 'renamed' }], options), candidate);
  assert.deepEqual(propose(parent, [local], options), parent);
  assert.deepEqual(propose(parent, [dev], [16]), parent);
  assert.deepEqual(propose(parent, [{ ...dev, tokens: null }], options), parent);
  assert.deepEqual(propose(parent, [{ ...dev, error: 'timeout' }], options), parent);
  assert.throws(() => propose(parent, [example], options));
  assert.throws(() => propose(parent, [dev], [57]));
  assert.deepEqual(options, [48, 32, 16]);
});

test('V7 selection requires complete ordered validation pairs and valid tolerances', () => {
  const other = { ...example, task: 'b' };
  const dev = { ...example, split: 'development' as const };
  const select = (a: Observation[], b: Observation[]) =>
    selectPolicy(parent, candidate, a, b, thresholds);
  assert.throws(() => select([example], [example, other]));
  assert.throws(() => select([example, other], [other, example]));
  assert.throws(() => select([dev], [dev]));
  assert.throws(() => select([example, example], [example, example]));
  for (const bad of [{ tokens: -1 }, { tokens: 0.5 }, { calls: -1 }, { ms: Infinity }, { ms: -1 }])
    assert.throws(() => select([example], [{ ...example, ...bad }]));
  for (const timeTolerance of [-1, NaN, 2]) {
    assert.throws(() =>
      selectPolicy(parent, candidate, [example], [example], { ...thresholds, timeTolerance }),
    );
  }
});

test('V7 deployment counts all failed attempts, preserves every success and rejects noisy ties', () => {
  const missed = { ...example, task: 'b', passed: false };
  const before = [example, missed];
  const decide = (after: Observation[]) =>
    selectPolicy(parent, candidate, before, after, thresholds);
  assert.ok(decide([example, { ...missed, passed: true }]).accepted);
  assert.equal(
    decide([
      { ...example, passed: false },
      { ...missed, passed: true },
    ]).reason,
    'regression',
  );
  assert.equal(decide([example, { ...missed, tokens: 10 }]).selected.initialChecks, 32);
  assert.equal(decide([{ ...example, ms: 80 }, missed]).accepted, false);
  assert.equal(decide([{ ...example, ms: 79 }, missed]).accepted, true);
  assert.equal(decide([{ ...example, ms: 120, tokens: 50 }, missed]).accepted, true);
  assert.equal(decide([{ ...example, ms: 121, tokens: 50 }, missed]).accepted, false);
  assert.equal(decide([{ ...example, ms: 50, tokens: 101 }, missed]).accepted, false);
  for (const bad of [{ tokens: null }, { error: 'provider' }]) {
    const decision = decide([
      { ...example, tokens: 60 },
      { ...missed, ...bad },
    ]);
    assert.equal(decision.accepted, false);
    assert.deepEqual(decision.selected, parent);
  }
  assert.equal(selectPolicy(parent, candidate, [], [], thresholds).accepted, false);
  assert.equal(
    selectPolicy(parent, candidate, [missed], [{ ...missed, passed: true }], thresholds).accepted,
    false,
  );
  assert.equal(
    selectPolicy(parent, parent, [example], [{ ...example, ms: 10 }], thresholds).accepted,
    false,
  );
});
