import test from 'node:test';
import assert from 'node:assert/strict';
import { planCpu, replayCpu, validateCpuEngine } from '../src/reproduction/cpu.mts';
import { frozen } from '../src/v6/protocol.mts';
import { arms } from '../src/v6/strategy.mts';

test('CPU protocol keeps each complete paired task in frozen order, separate from GPU references', () => {
  const demo = planCpu(),
    primary = frozen();
  const tasks = new Set(demo.order.map((s) => s.task));
  assert.equal(tasks.size, 2);
  assert.equal(demo.phase, 'cpu-demo');
  assert.deepEqual(demo.limits, primary.limits);
  assert.equal(demo.checkLimit, primary.checkLimit);
  assert.equal(demo.evaluator, primary.evaluator);
  assert.deepEqual(
    demo.order,
    primary.order.filter((s) => tasks.has(s.task)),
  );
  assert.equal(demo.order.length, tasks.size * arms.length);
  assert.ok(Object.values(primary.profiles).every((p) => p.revision !== demo.profile.revision));
});

test('CPU validation fails closed on an accidental GPU, unplanned runtime, tools or model switch', () => {
  const plan = planCpu();
  const engine = {
    ...plan.profile,
    ...plan.runtime,
    toolExecution: false,
    concurrency: 1,
    probe: { valid: true, execution: false },
  };
  validateCpuEngine(engine, plan);
  for (const change of [
    { device: 'cuda' },
    { torch: 'legacy' },
    { model: 'other/model' },
    { toolExecution: true },
    { concurrency: 2 },
  ]) {
    assert.throws(() => validateCpuEngine({ ...engine, ...change }, plan));
  }
});

test('reference headers and partial runs cannot count as fresh CPU replays', async () => {
  await assert.rejects(
    replayCpu(
      JSON.stringify({ id: 'cpu-new', source: 'local-inference', plan: planCpu() }),
      'cpu-new',
    ),
    /header/,
  );
});
