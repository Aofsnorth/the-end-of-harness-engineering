import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Context } from '../src/contracts.mts';
import {
  initialSnapshot,
  predeploy,
  readSnapshot,
  sylph,
  teohe,
  withSnapshot,
} from '../src/evolution/index.mts';
import { apply, choices, diff, proposal } from '../src/evolution/policy.mts';
import {
  cheapest,
  metaHarness,
  pareto,
  screen,
  trainProposer,
  withProposer,
} from '../src/evolution/index.mts';

// Scripted responses test control flow only. They never enter empirical analysis.
function scripted(id: string, responses: string[], family = id) {
  const requests: { role: string; prompt: string }[] = [];
  const records: { event: string; detail: unknown }[] = [];
  const ctx: Context = {
    task: { id, family, prompt: 'Return one expression.', references: [] },
    remaining: () => ({
      calls: 24 - requests.length,
      ms: 1000 - 5 * requests.length,
      tokens: 4096 - 8 * requests.length,
      active: 0,
    }),
    ask: async (role, prompt) => {
      const reply = responses[requests.length];
      if (reply === undefined) throw new Error('No scripted reply');
      requests.push({ role, prompt });
      return reply;
    },
    check: (answer) => (answer === 'valid' ? '' : 'development failed'),
    record: (event, detail) => {
      records.push({ event, detail });
    },
  };
  return { ctx, requests, records };
}

test('policy interpreter is closed to new effects and rejects replayed or malformed edits', () => {
  assert.throws(() => readSnapshot(null));
  assert.throws(() => readSnapshot({ ...initialSnapshot, revision: -1 }));
  assert.throws(() =>
    readSnapshot({ ...initialSnapshot, source: 'solve direct\naudit skip\nexec' }),
  );
  assert.throws(() => readSnapshot({ ...initialSnapshot, blueprint: 'edit score' }));
  assert.throws(() => apply(initialSnapshot, 'audit skip'));
  assert.equal(proposal('solve boundaries\nwrite score', choices(initialSnapshot)), null);
  const onlyAudit = readSnapshot({ ...initialSnapshot, blueprint: 'revise audit' });
  assert.deepEqual(choices(onlyAudit), ['audit challenge']);
  assert.throws(() => apply(onlyAudit, 'solve types'));
  const child = apply(onlyAudit, 'audit challenge');
  assert.equal(diff(onlyAudit, child), '-audit skip\n+audit challenge');
  assert.equal(child.revision, 1);
  assert.ok(Object.isFrozen(child));
});

test('TEOHE applies the change, logs resource deltas and starts the next task clean', async () => {
  const first = scripted('first', ['bad', 'solve boundaries # check endpoints', 'valid']);
  assert.equal(await teohe(first.ctx), 'valid');
  assert.match(first.requests[1].prompt, /development failed/);
  assert.match(first.requests[2].prompt, /boundary values/);
  assert.doesNotMatch(first.requests[2].prompt, /development failed/);
  const log = JSON.stringify(first.records);
  assert.match(log, /"action":"accept"/);
  assert.match(log, /"calls":3,"ms":15,"budgetTokens":24,"usd":null/);
  const second = scripted('second', ['valid', 'solve invariant', 'bad']);
  assert.equal(await teohe(second.ctx), 'valid');
  assert.equal(second.requests[0].prompt, first.requests[0].prompt);
  assert.match(JSON.stringify(second.records), /"regression":true/);
  assert.match(JSON.stringify(second.records), /"action":"rollback"/);
});

test('an invalid proposal cannot claim a lucky retry, and an audit really calls the model', async () => {
  const invalid = scripted('invalid', ['bad', 'audit write-score', 'valid']);
  assert.equal(await teohe(invalid.ctx), 'bad');
  assert.match(JSON.stringify(invalid.records), /invalid-edit/);
  const audit = scripted('audit', ['bad', 'audit challenge', 'bad', 'valid']);
  assert.equal(await teohe(audit.ctx), 'valid');
  assert.equal(audit.requests.at(-1)?.role, 'challenger');
  await assert.rejects(teohe(scripted('propagate', ['valid']).ctx), /No scripted reply/);
});

test('Sylph diagnosis is an input to the evolver, not an override of development tests', async () => {
  const sim = scripted('diagnosis', ['bad', 'claims success', 'solve types', 'bad']);
  assert.equal(await sylph(sim.ctx), 'bad');
  assert.deepEqual(
    sim.requests.map((call) => call.role),
    ['worker', 'diagnostician', 'evolver', 'worker'],
  );
  assert.match(sim.requests[2].prompt, /claims success/);
  assert.match(JSON.stringify(sim.records), /"reason":"no-gain"/);
});

const training = () =>
  scripted('train', [
    'bad',
    'solve types',
    'bad',
    'revise solve # focus on plan',
    'bad',
    'solve boundaries',
    'valid',
  ]);
const weak = ['bad', 'solve invariant', 'bad'];
const strong = ['valid', 'solve invariant', 'valid'];

test('predeploy learns strategy and initial code from training then promotes on unseen family', async () => {
  const train = training();
  const validation = scripted('validation', [...weak, ...strong]);
  const snapshot = await predeploy([train.ctx], [validation.ctx]);
  assert.equal(snapshot.blueprint, 'revise solve');
  assert.equal(snapshot.source, 'solve boundaries\naudit skip');
  assert.equal(train.requests[3].role, 'meta-evolver');
  assert.equal(snapshot.revision, 2);
  const future = scripted('test', strong);
  assert.equal(await withSnapshot(snapshot)(future.ctx), 'valid');
  assert.match(future.requests[0].prompt, /boundary values/);
  assert.doesNotMatch(future.requests[0].prompt, /train|validation|valid/);
});

test('predeploy rejects split leakage before inference and restores parent on regression', async () => {
  const train = training();
  await assert.rejects(predeploy([train.ctx], [scripted('v', [], 'train').ctx]), /overlap/);
  await assert.rejects(predeploy([], [train.ctx]), /required/);
  assert.equal(train.requests.length, 0);
  const regress = scripted('regress', [...strong, ...weak]);
  const improvements = ['b', 'c'].map((id) => scripted(id, [...weak, ...strong]).ctx);
  const result = await predeploy([train.ctx], [regress.ctx, ...improvements]);
  assert.deepEqual(result, initialSnapshot);
  assert.match(JSON.stringify(train.records), /"regressions":\["regress"\]/);
});

test('Meta-Harness reads a chosen trace selectively and has no ambient access to others', async () => {
  const run = scripted('archive', [
    'bad-one',
    'solve boundaries',
    'bad-two',
    'B',
    'solve types',
    'valid',
  ]);
  assert.equal(await metaHarness(run.ctx), 'valid');
  assert.doesNotMatch(run.requests[3].prompt, /bad-one|bad-two/);
  assert.match(run.requests[4].prompt, /bad-two/);
  assert.doesNotMatch(run.requests[4].prompt, /bad-one/);
  const invalid = scripted('bad-id', ['valid', 'solve invariant', 'bad', '../secret']);
  assert.equal(await metaHarness(invalid.ctx), 'valid');
  assert.equal(invalid.requests.length, 4);
});

test('a seeded training step updates real tabular logits, then freezes for a new task', async () => {
  const run = scripted('development', ['bad', 'valid']);
  const model = await trainProposer([run.ctx], 1, 1);
  // Seed 1 samples the first of four equiprobable actions.
  assert.deepEqual(model.weights.failed, [0.1875, -0.0625, -0.0625, -0.0625]);
  assert.ok(Object.isFrozen(model.weights.failed));
  assert.deepEqual(model.weights.passed, [0, 0, 0, 0]);
  const strategy = withProposer(model);
  await assert.rejects(strategy(run.ctx), /training task reused/);
  const fresh = scripted('new', ['bad', 'valid']);
  assert.equal(await strategy(fresh.ctx), 'valid');
  assert.match(fresh.requests[1].prompt, /boundary values/);
  const abstain = scripted('new2', ['valid']);
  assert.equal(await strategy(abstain.ctx), 'valid');
  await assert.rejects(trainProposer([], 1));
  assert.throws(() => withProposer({ trainIds: ['x'], weights: { passed: [], failed: [] } }));
});

const settings = {
  seed: 12,
  unit: 'ms' as const,
  draws: 5000,
  threshold: 0.7,
  qualityLoss: 0.1,
  relativeCostIncrease: null,
};
const slower = { quality: 1, cost: 20 };
const faster = { quality: 1, cost: 10 };
const failed = { quality: 0, cost: 5 };

test('Bayesian screening uses repeat-level pairs, stays deterministic, and separates deployment', () => {
  const task = { id: 'one', parent: [faster, faster], candidate: [slower, slower] };
  assert.equal(screen([task], settings).support, 0);
  assert.equal(screen([{ ...task, parent: [failed, failed] }], settings).support, 1);
  assert.equal(screen([{ ...task, candidate: [faster, faster] }], settings).support, 0);
  // Equal-quality mixed costs (5,15) beat 10 in half the Dirichlet(1,1) draws.
  const mixed = {
    ...task,
    candidate: [
      { quality: 1, cost: 5 },
      { quality: 1, cost: 15 },
    ],
  };
  const result = screen([mixed], settings);
  assert.ok(Math.abs(result.support - 0.5) < 0.03);
  assert.deepEqual(screen([mixed], settings), result);
  assert.equal(result.promote, false);
  // A local win need not meet the deployment constraint.
  const start = { quality: 0.8, cost: 100 };
  const cheap = { quality: 0.75, cost: 1 };
  assert.equal(
    screen([{ ...task, parent: [start, start], candidate: [cheap, cheap] }], settings).promote,
    true,
  );
  assert.equal(cheapest([start, cheap], 0.8), start);
  assert.equal(cheapest([start, cheap], 0.85), null);
  assert.throws(() => screen([{ ...task, parent: [failed] }], settings));
  assert.throws(() => screen([{ ...task, parent: [{ quality: 0, cost: 0 }, failed] }], settings));
  assert.throws(() => screen([task, task], settings));
  assert.throws(() => screen([task], { ...settings, seed: -1 }));
});

test('Pareto reruns both versions three times, including failures, and reports the time axis', async () => {
  const run = scripted('pareto', ['bad', 'solve types', 'valid', 'valid', 'bad', 'bad', 'valid']);
  assert.equal(await pareto(run.ctx), 'valid');
  assert.equal(run.requests.length, 7);
  assert.equal(run.records.filter((entry) => entry.event === 'development.trial').length, 6);
  assert.match(JSON.stringify(run.records.at(-1)), /"unit":"ms"/);
});
