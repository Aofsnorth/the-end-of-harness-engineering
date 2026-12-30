import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults } from '../src/budget.mts';
import { run } from '../src/controller.mts';
import { teohe } from '../src/evolution/index.mts';
import { byId } from '../src/problems.mts';

test('scripted development patch runs in the real verifier and replays without a provider', async () => {
  const inputs = ['Math.floor(x/y)', 'solve boundaries # rounding', 'Math.ceil(x/y)'];
  const task = byId('sheets');
  const recorded = await run(task, teohe, {
    sol: true,
    fixture: true,
    provider: async () => ({ answer: inputs.shift() ?? '', request: null, usage: null, tools: [] }),
  });
  const decision = recorded.events.find((event) => event.kind === 'policy.evolution.decision');
  assert.match(JSON.stringify(decision), /"reason":"improved"/);
  assert.equal(recorded.result.pass, true);
  assert.equal(recorded.result.tokens, null);
  const replay = await run(task, teohe, {
    sol: true,
    fixture: true,
    events: JSON.parse(JSON.stringify(recorded.events)),
  });
  assert.deepEqual(replay.result, recorded.result);
  const tampered = recorded.events.map((event) =>
    event === decision ? { kind: event.kind, data: { action: 'rollback' } } : event,
  );
  await assert.rejects(
    run(task, teohe, { sol: true, fixture: true, events: tampered }),
    /Trace mismatch/,
  );
});

test('the controller stops adaptation if the proposal exhausts its budget', async () => {
  const recorded = await run(byId('sheets'), teohe, {
    sol: true,
    fixture: true,
    limits: { ...defaults, calls: 2 },
    provider: async () => ({ answer: 'solve invariant', request: null, usage: null, tools: [] }),
  });
  assert.equal(recorded.result.error, 'budget');
  assert.equal(recorded.result.pass, false);
  assert.equal(recorded.result.calls, 2);
  assert.ok(!recorded.events.some((event) => event.kind === 'policy.evolution.decision'));
});
