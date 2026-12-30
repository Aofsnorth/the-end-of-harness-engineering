import assert from 'node:assert/strict';
import test from 'node:test';
import {
  forgetting,
  planning,
  runContinual,
  search,
  solo,
  type Evaluate,
  type Stage,
} from '../src/teams/index.mts';

// A scripted crossover. Family A benefits from planning, family B from solo.
function stage(family: string): Stage {
  return {
    train: { split: 'development', id: family, family },
    validation: [{ split: 'validation', id: `${family}-validation`, family }],
    anchors: [{ split: 'anchor', id: `${family}-anchor`, family: 'pooled' }],
    probes: [{ split: 'probe', id: `${family}-probe`, family: 'pooled' }],
  };
}
const team = { solo, planning };
const stream = [stage('A'), stage('B')];
const evaluate: Evaluate = async (id, mode) => ({
  solved: mode === (id.startsWith('A') ? 'planning' : 'solo'),
  calls: mode === 'planning' ? 3 : 1,
  valid: true,
});

test('first exposure precedes learning, validation reruns parents and anchors prevent regression', async () => {
  const order: string[] = [];
  const result = await runContinual(stream, team, async (...args) => {
    order.push([args[0], args[1], args[3]].join('/'));
    return evaluate(...args);
  });
  assert.deepEqual(order.slice(0, 4), [
    'A/solo/first',
    'A/planning/explore',
    'A-validation/solo/validation',
    'A-validation/planning/validation',
  ]);
  assert.deepEqual(
    result.history.map((h) => [h.first.mode, h.first.solved, h.improvement, h.lost, h.accepted]),
    [
      ['solo', false, 1, 0, true],
      ['planning', false, 1, 1, false],
    ],
  );
  assert.equal(result.router.memory.length, 2);
  assert.ok(result.router.memory.every((r) => r.taskId === 'A'));
  assert.equal(result.forgetting, 0);
  assert.deepEqual(result.costs, { first: 4, explore: 4, validation: 8, retention: 4, probe: 9 });
  assert.equal(result.calls, 29);
  assert.equal(search(result.router, 'B', 24).mode, 'planning');
});

test('probe outcomes affect forgetting only, never acceptance or training', async () => {
  const result = await runContinual(stream, team, evaluate, { maxLoss: 1 });
  assert.equal(result.history.at(-1)?.accepted, true);
  assert.equal(result.forgetting, 1);
  const reversed = await runContinual(
    stream,
    team,
    async (...args) => {
      const row = await evaluate(...args);
      return args[3] === 'probe' ? { ...row, solved: !row.solved } : row;
    },
    { maxLoss: 1 },
  );
  assert.deepEqual(result.router, reversed.router);
  assert.equal(reversed.forgetting, 0);
  assert.equal(search(result.router, 'B', 24).mode, 'solo');
});

test('reordering development families starts a new trajectory and records first-contact decisions', async () => {
  const forward = await runContinual(stream, team, evaluate);
  const reversed = await runContinual(stream.toReversed(), team, evaluate);
  assert.equal(forward.history.find((h) => h.taskId === 'B')?.first.mode, 'planning');
  assert.equal(reversed.history.find((h) => h.taskId === 'B')?.first.mode, 'solo');
  assert.equal(reversed.history[0]?.changed, false);
  assert.equal(reversed.history[0]?.accepted, false);
});

test('invalid, unchanged, or nonimproving proposals cannot persist', async () => {
  for (const override of [
    { solved: false, valid: false },
    { solved: false, valid: true },
    { solved: true, valid: true },
  ]) {
    const outcome = await runContinual([stage('A')], team, async (...args) => {
      const row = await evaluate(...args);
      return args[3] === 'validation' ? { ...row, ...override } : row;
    });
    assert.equal(outcome.history[0]?.accepted, false);
    assert.equal(outcome.router.memory.length, 0);
  }
});

test('split and meter checks reject overlap, test contamination, zero budget and impossible meters', async () => {
  const a = stage('A');
  await assert.rejects(runContinual([a, a], team, evaluate), /Overlapping/);
  await assert.rejects(
    runContinual(
      [{ ...a, train: { ...a.train, split: 'test' } } as unknown as Stage],
      team,
      evaluate,
    ),
    /invalid/,
  );
  await assert.rejects(runContinual(stream, team, evaluate, { limit: 0 }), /Infeasible/);
  await assert.rejects(
    runContinual(stream, team, async () => ({ solved: true, valid: true, calls: 25 })),
    /metered/,
  );
});

test('forgetting uses the best earlier rate per task, excluding the last task', () => {
  assert.equal(forgetting([[0.3]]), null);
  assert.equal(forgetting([[0.5], [1, 0.5], [0.5, 0.25, 1]]), 0.375);
  assert.throws(() => forgetting([[1], [0]]), /matrix/);
  assert.throws(() => forgetting([[Number.NaN]]), /matrix/);
});
