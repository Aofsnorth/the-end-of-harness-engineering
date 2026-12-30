import assert from 'node:assert/strict';
import test from 'node:test';
import { runPolicyStream, type Stage, type Measure } from '../src/v7/policy-stream.mts';

// Paired counters are synthetic to test the research API. They are never model
// score evidence. A caller supplies measured rows keyed by profile, task and policy.
const profile = 'a'.repeat(64);
const stage = (i: number): Stage => ({
  development: { task: 'dev' + i, family: 'train', split: 'development' },
  validation: [{ task: 'val' + i, family: 'selection', split: 'validation' }],
  anchors: [{ task: 'anchor' + i, family: 'retention', split: 'anchor' }],
  probes: [{ task: 'probe' + i, family: 'unseen', split: 'probe' }],
});
const plan = {
  profile,
  parent: { initialChecks: 16 },
  options: [16, 32, 48],
  thresholds: { tokenTolerance: 0, timeTolerance: 0 },
  stages: [stage(1), stage(2)],
  mode: 'continual' as const,
};

const pairs: Readonly<Record<string, readonly boolean[]>> = {
  dev1: [false, true, true],
  dev2: [true, true, true],
  val1: [true, true, true],
  val2: [true, true, true],
  anchor1: [false, true, true],
  anchor2: [false, true, true],
  probe1: [true, true, false],
  probe2: [false, true, true],
};
const measured: Measure = (item, p, source) => {
  if (source !== profile) throw Error('Missing profile observations');
  const i = plan.options.indexOf(p.initialChecks);
  const passed = pairs[item.task]?.[i];
  if (passed === undefined) throw Error('Unmeasured pair');
  return { passed, calls: 1, tokens: 100 - 10 * i, ms: 40 - i, error: null };
};

test('V7 policy stream scores first encounters before updates, then measures forgetting independently', async () => {
  const result = await runPolicyStream(plan, measured);
  assert.deepEqual(
    result.journal.map((s) => [s.parent.initialChecks, s.first.passed]),
    [
      [16, false],
      [32, true],
    ],
  );
  assert.deepEqual(
    result.journal.map((s) => s.selected.initialChecks),
    [32, 48],
  );
  assert.equal(result.forgetting, 1);
  const reverse = await runPolicyStream({ ...plan, stages: [...plan.stages].reverse() }, measured);
  assert.equal(reverse.forgetting, 0);
  assert.deepEqual(
    reverse.journal.map((s) => s.first.passed),
    [true, true],
  );
  const fresh = await runPolicyStream({ ...plan, mode: 'fresh' }, measured);
  assert.deepEqual(
    fresh.journal.map((s) => s.selected.initialChecks),
    [16, 16],
  );
  assert.deepEqual(
    fresh.journal.map((s) => s.first.passed),
    [false, true],
  );
  assert.equal(plan.parent.initialChecks, 16);
});

test('V7 history guard vetoes losing an anchor. Probe errors never choose a policy', async () => {
  const result = await runPolicyStream(plan, async (item, p, source) => {
    const score = await measured(item, p, source);
    if (item.split === 'anchor' && p.initialChecks === 48) return { ...score, passed: false };
    if (item.split === 'probe') return { ...score, passed: false, error: 'timeout', tokens: null };
    return score;
  });
  assert.equal(result.journal[1].decision?.reason, 'regression');
  assert.equal(result.selected.initialChecks, 32);
  assert.equal(result.forgetting, null);
});

test('V7 stream rejects task and family leakage before the first trial', async () => {
  const first = stage(1),
    second = stage(2);
  let called = false;
  for (const bad of [
    { ...second, probes: first.probes },
    { ...second, anchors: [] },
    { ...second, development: { ...second.development, family: 'selection' } },
  ])
    await assert.rejects(
      runPolicyStream({ ...plan, stages: [first, bad] }, (...args) => {
        called = true;
        return measured(...args);
      }),
    );
  assert.equal(called, false);
});
