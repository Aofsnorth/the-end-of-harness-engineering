import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { calibrate } from '../src/v6/setup.mts';
import { frozen } from '../src/v6/protocol.mts';
import { canonical, namespace, planFor, schedule, hints } from '../src/v7/protocol.mts';
import { logName } from '../src/v7/study.mts';
import { play } from '../src/v7/trial.mts';
import { auditWire } from '../src/v7/traffic.mts';

const smoke = 'data/v7/smoke.json';
const config = JSON.parse(readFileSync(smoke, 'utf8'));
test('V7 pins the original V6 plan, inheriting its evaluator, limits and task order constraints', () => {
  const ref = frozen();
  for (const file of [smoke, 'data/v7/pilot.json']) {
    const plan = planFor(file);
    assert.deepEqual(plan.limits, ref.limits);
    assert.equal(plan.evaluator, ref.evaluator);
    assert.deepEqual(plan.order, schedule(plan.config).order);
    const evaluation = plan.order.filter((s) => s.phase === 'evaluation');
    assert.equal(
      evaluation.length,
      plan.config.arms.length * plan.config.tasks.length * plan.config.repeats,
    );
    assert.equal(new Set(evaluation.map((s) => JSON.stringify(s))).size, evaluation.length);
  }
});
test('plan validation rejects budget inflation, split leakage, unsupported tools and unknown parameters', () => {
  for (const delta of [
    { maxTrials: 1 },
    { arms: ['teohe7'] },
    { development: config.tasks },
    { validation: config.development },
    { repeats: 0 },
    { options: [16, 57] },
    { arms: [...config.arms, 'bad'] },
    { tools: ['shell'] },
    { thresholds: { timeTolerance: -1, tokenTolerance: 0 } },
    { answer: 'x' },
  ])
    assert.throws(() => schedule({ ...config, ...delta }));
  for (const value of ['../x', 'v7-', 'v7-A', 'v7-a.jsonl', 'v7-../a'])
    assert.throws(() => logName(value));
});
test('canonical identities distinguish revision, template, precision and permission changes', () => {
  const p = planFor(smoke);
  const engine = {
    hardware: 'fixture',
    probe: { valid: true },
    effectiveMode: 'greedy_search',
    templateSha256: '1'.repeat(64),
    model: 'same',
    revision: 'v1',
    format: 'fp32',
    tokenizerRevision: 'a',
  };
  assert.equal(canonical({ a: 1, b: 2 }), canonical({ b: 2, a: 1 }));
  const key = namespace(engine, p);
  for (const delta of [
    { model: 'other' },
    { revision: 'v2' },
    { format: 'nf4' },
    { tokenizerRevision: 'b' },
    { templateSha256: '2'.repeat(64) },
  ])
    assert.notEqual(namespace({ ...engine, ...delta }, p), key);
  assert.notEqual(namespace(engine, { ...p, sources: { ...p.sources, 'prompt.md': 'new' } }), key);
});
test('official V6 arm can replay a complete real trace through the V7 boundary without IO to the model', async () => {
  const plan = planFor('data/v7/pilot.json');
  const lines = readFileSync('data/v6/lfm3.jsonl', 'utf8').trim().split('\n');
  const [head, ...rows] = lines.map((s) => JSON.parse(s));
  const earlier = rows.find((r) => r.arm === 'teohe6' && r.result.calls > 0);
  const slot = {
    phase: 'evaluation' as const,
    task: earlier.task,
    arm: 'teohe6' as const,
    repeat: 0,
  };
  const settings = {
    profile: head.engine,
    program: calibrate().selected,
    hints: hints(),
    tools: plan.config.tools,
    policy: { initialChecks: 16 },
  };
  const row = await play(slot, settings, { events: earlier.events });
  assert.deepEqual(row.result, earlier.result);
  assert.deepEqual(row.events, earlier.events);
  await assert.rejects(play(slot, settings, { events: earlier.events.slice(1) }));
  const changed = structuredClone(row.events);
  const score = changed.at(-1);
  if (!score) throw Error('Missing score');
  score.data = {};
  await assert.rejects(play(slot, settings, { events: changed }), /mismatch/);
  assert.throws(() => auditWire([{ kind: 'dispatch', data: { prompt: 'x' } }], head.engine));
});
