import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sha } from '../src/manifest.mts';
import { clients, core, study } from '../src/v8/design.mts';
import { dispatch, cliSystem, type Dispatch } from '../src/v8/dispatch.mts';
import { trial } from '../src/v8/trial.mts';
import { summarize } from '../src/v8/study.mts';
import { calibrate } from '../src/v6/setup.mts';
import { checkPi } from '../src/api/plan.mts';

test('V8 balanced matrix and fixed task budgets', () => {
  const plan = study();
  for (const arm of core) assert.equal(plan.order.filter((s) => s.arm === arm).length, 8);
  const shared = plan.order.filter((s) => plan.shared.includes(s.task));
  for (const arm of [...core, ...clients])
    assert.deepEqual(
      new Set(shared.filter((s) => s.arm === arm).map((s) => s.task)),
      new Set(plan.shared),
    );
  assert.equal(plan.order.length, new Set(plan.order.map((s) => s.arm + '/' + s.task)).size);
  assert.equal(plan.limits.calls, 4);
});
test('V8 gateway rejects changes to the user task, tool schema and private paths', () => {
  const raw = {
    model: 'a',
    tools: [],
    stream: false,
    messages: [
      { role: 'system', content: 'agent://text' },
      { role: 'user', content: 'work' },
    ],
  };
  assert.equal(cliSystem(raw, 'a', 'work'), 'agent://text');
  assert.throws(() => cliSystem(raw, 'a', 'extra'));
  assert.throws(() => cliSystem({ ...raw, tools: ['bash'] }, 'a', 'work'));
  raw.messages[0].content = 'C:/private/file';
  assert.throws(() => cliSystem(raw, 'a', 'work'));
});
const fixture = {
  systemHash: sha('fixture'),
  systemChars: 7,
  sent: true,
  reply: {
    answer: '0',
    model: 'fixture',
    input: 21,
    output: 1,
    cached: 0,
    finish: 'stop' as const,
  },
};
test('V8 rejects altered scores and distinguishes a failed dispatch from a wrong answer', async () => {
  const plan = study();
  const program = calibrate().selected;
  const slot = { arm: 'teohe8' as const, task: 'js-center' };
  const send: Dispatch = async () => fixture;
  const row = await trial(plan, slot, program, { dispatch: send });
  assert.deepEqual(await trial(plan, slot, program, { events: row.events }), row);
  const score = row.events.at(-1);
  if (!score) throw Error('missing score');
  score.data = {};
  await assert.rejects(trial(plan, slot, program, { events: row.events }), /Trace mismatch/);
  const bad = await trial(plan, slot, program, {
    dispatch: async () => ({ ...fixture, reply: undefined, error: 'timeout' }),
  });
  assert.equal(bad.result.error, 'timeout');
  assert.equal(bad.result.calls, 1);
  assert.equal(bad.result.input, null);
  assert.equal(summarize([row, bad], ['teohe8'], 4)[0].tokensPerPass, null);
});
test('V8 CLI integration checks wire formatting only, never calls an inference endpoint', {
  skip: process.env.TEOHE_TEST_LOCAL_CLI !== '1',
}, async () => {
  const plan = study();
  checkPi(plan.pi);
  const ask = dispatch(plan, plan.models[0], async (system, prompt) => {
    assert.equal(prompt, 'Return the number 0.');
    return { ...fixture, systemChars: system.length, systemHash: sha(system) };
  });
  for (const arm of ['pi', ...clients] as const) {
    const value = await ask(arm, 'Return the number 0.', 90000);
    assert.equal(value.error, undefined, arm + ' ' + value.error);
    assert.equal(value.reply?.answer, '0');
  }
});
