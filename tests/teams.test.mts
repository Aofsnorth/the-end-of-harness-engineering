import assert from 'node:assert/strict';
import test from 'node:test';
import type { Context } from '../src/contracts.mts';
import { byId, exposed } from '../src/problems.mts';
import { inspect } from '../src/sandbox.mts';
import {
  council,
  independent,
  learned,
  planning,
  rule,
  search,
  targeted,
  trainRouter,
  type Sample,
} from '../src/teams/index.mts';

// Synthetic responses exercise orchestration only. No model quality is inferred.
function fixture(replies: Record<string, string[]>, limit = 24) {
  const calls: { role: string; prompt: string }[] = [];
  const events: { event: string; detail: unknown }[] = [];
  let active = 0;
  let peak = 0;
  let checks = 0;
  const ctx: Context = {
    task: {
      id: 'unseen',
      family: 'stock',
      prompt: 'Return a single expression',
      references: ['snapshot-123'],
    },
    async ask(role, prompt) {
      if (calls.length >= limit) throw new Error('Budget exhausted');
      calls.push({ role, prompt });
      active++;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => setImmediate(resolve));
      active--;
      const value = replies[role]?.shift();
      if (value === 'ERROR') throw new Error('Provider failure');
      return value ?? role;
    },
    remaining: () => ({ calls: limit - calls.length, active, tokens: 4096, ms: 90000 }),
    check(answer) {
      checks++;
      return answer === 'x+y' ? '' : 'Addition missing';
    },
    record: (event, detail) => events.push({ event, detail }),
  };
  return { ctx, calls, events, peak: () => peak, checks: () => checks };
}

test('Council routes the snapshot through researchers and requires three consecutive clean rounds', async () => {
  const run = fixture({
    integrator: ['x+y'],
    reviewer: ['CLEAN', 'CLEAN', 'wrong operation', 'CLEAN', 'CLEAN', 'CLEAN', 'CLEAN'],
    debugger: ['x-y', 'x+y'],
  });
  assert.equal(await council(run.ctx), 'x+y');
  assert.equal(run.peak(), 3);
  assert.deepEqual(
    run.calls.slice(0, 9).map((c) => c.role),
    [
      'researcher-1',
      'researcher-2',
      'mentor-1',
      'mentor-2',
      'mentor-3',
      'coordinator',
      'worker-1',
      'worker-2',
      'integrator',
    ],
  );
  for (const { role, prompt } of run.calls) {
    assert.equal(prompt.includes('snapshot-123'), role.startsWith('researcher'));
    if (role === 'coordinator')
      assert.match(prompt, /researcher-1.*researcher-2.*mentor-1.*mentor-2.*mentor-3/);
    if (role === 'integrator') assert.match(prompt, /worker-1.*worker-2/);
    if (role === 'reviewer') assert.doesNotMatch(prompt, /mentor|coordinator|debugger/);
  }
  assert.equal(run.checks(), 6);
  assert.equal(run.calls.filter((c) => c.role === 'debugger').length, 2);
  assert.ok(run.calls.some((c) => c.role === 'debugger' && c.prompt.includes('Addition missing')));
  assert.deepEqual(run.events.at(-1), {
    event: 'council.stop',
    detail: { reason: 'clean', consecutive: 3 },
  });
});

test('Council reports its hard stop even with two clean reviews', async () => {
  const run = fixture({ integrator: ['x+y'], reviewer: ['CLEAN', 'CLEAN'] }, 11);
  assert.equal(await council(run.ctx), 'x+y');
  assert.equal(run.calls.length, 11);
  assert.deepEqual(run.events.at(-1), {
    event: 'council.stop',
    detail: { reason: 'budget', consecutive: 2 },
  });
});

test('Council passes a real sandbox failure to debugging and retests the resulting patch', async () => {
  const task = byId('stock');
  const run = fixture({
    integrator: [task.original],
    reviewer: ['CLEAN', 'CLEAN', 'CLEAN', 'CLEAN'],
    debugger: ['Math.max(0,x-y)'],
  });
  const reason = inspect(task, task.original);
  assert.ok(reason);
  let checks = 0;
  const answer = await council({
    ...run.ctx,
    task: exposed(task),
    check: (candidate) => {
      checks++;
      return inspect(task, candidate);
    },
  });
  assert.equal(inspect(task, answer), '');
  assert.equal(checks, 4);
  assert.ok(run.calls.some((c) => c.role === 'debugger' && c.prompt.includes(reason)));
});

test('parallel provider failure drains siblings and a short budget never starts half a team', async () => {
  const run = fixture({ 'planner-1': ['ERROR'] });
  await assert.rejects(planning(run.ctx), /Provider failure/);
  assert.equal(run.ctx.remaining().active, 0);
  assert.equal(run.calls.length, 2);
  const short = fixture({}, 1);
  await assert.rejects(independent(short.ctx), /Insufficient/);
  assert.equal(short.calls.length, 0);
});

test('P, I and V interventions isolate plans, implementation and review', async () => {
  const p = fixture({ worker: ['x+y'] });
  assert.equal(await planning(p.ctx), 'x+y');
  assert.match(p.calls.at(-1)?.prompt ?? '', /planner-1.*planner-2/);
  const i = fixture({ 'worker-1': ['x-y'], 'worker-2': ['x+y'] });
  assert.equal(await independent(i.ctx), 'x+y');
  assert.equal(i.peak(), 2);
  const v = fixture({ worker: ['x+y'], reviewer: ['bad'], debugger: ['x-y'] });
  assert.equal(await targeted(v.ctx), 'x+y');
  assert.deepEqual(v.events.at(-1)?.detail, { regression: true });
});

const example: Sample = {
  split: 'development',
  family: 'stock',
  taskId: 'train',
  mode: 'solo',
  solved: false,
  calls: 1,
  limit: 24,
};
const good: Sample = { ...example, mode: 'planning', solved: true, calls: 3 };

test('search is deterministic, respects call budget and backs up 64 predicted leaves without model calls', async () => {
  const model = trainRouter([example, good]);
  const decision = search(model, 'stock', 24);
  assert.equal(decision.mode, 'planning');
  assert.equal(
    decision.visits.reduce((n, b) => n + b.visits, 0),
    64,
  );
  assert.equal(search(model, 'stock', 2).mode, 'solo');
  assert.deepEqual(
    search(trainRouter(JSON.parse(JSON.stringify(model.memory))), 'stock', 24),
    decision,
  );
  assert.equal(search(model, 'new-family', 24).source, 'pooled');
  assert.equal(search(trainRouter([]), 'stock', 24).source, 'cold-start');
  const run = fixture({ worker: ['x+y'] });
  assert.equal(await learned(model)(run.ctx), 'x+y');
  assert.equal(run.calls.length, 3);
  assert.deepEqual(run.events[0]?.detail, decision);
  const baseline = fixture({ worker: ['x+y'], reviewer: ['CLEAN'] });
  await rule(baseline.ctx);
  assert.deepEqual(
    baseline.calls.map((c) => c.role),
    ['worker', 'reviewer'],
  );
  const short = fixture({}, 1);
  await rule(short.ctx);
  assert.equal(short.calls.length, 1);
});

test('no test labels, invalid meters, or development instances in deployment', async () => {
  for (const patch of [
    { split: 'test' },
    { calls: 25 },
    { limit: 0 },
    { solved: true, calls: 0 },
    { mode: 'untrusted' },
  ]) {
    assert.throws(() => trainRouter([{ ...example, ...patch } as Sample]), /metered/);
  }
  const run = fixture({});
  await assert.rejects(learned(trainRouter([{ ...good, taskId: 'unseen' }]))(run.ctx), /reused/);
  assert.equal(run.calls.length, 0);
});
