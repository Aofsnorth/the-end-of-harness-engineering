import test from 'node:test';
import assert from 'node:assert/strict';
import { tasks, verify, feedback, parse, shouldRetry } from './tasks.mts';
import { summary, executeTrial, type Trial } from './experiment.mts';
import { address } from './pi.mts';
test('retry works against a small inference contract without files or a model', async () => {
  const row = await executeTrial(
    tasks[0],
    'teohe',
    1,
    100,
    async (_arm, prompt) => ({
      answer: prompt.includes('Development test feedback') ? 'B' : 'A',
      messages: 1,
      ms: 1,
      tokens: null,
    }),
    () => 0,
  );
  assert.equal(row.turns.length, 2);
  assert.equal(row.pass, true);
});
test('expired deadline cannot call provider', async () => {
  const row = await executeTrial(
    tasks[0],
    'pi',
    1,
    0,
    async () => {
      throw Error('unreachable');
    },
    () => 0,
  );
  assert.equal(row.requests, 0);
  assert.equal(row.error, 'timeout');
  assert.equal(row.pass, false);
});
test('each task has exactly one accepted answer', () => {
  for (const task of tasks)
    assert.equal(Object.keys(task.options).filter((c) => verify(task, c)).length, 1);
});
test('arbitrary text cannot select or execute code', () => {
  for (const s of ['__proto__', 'A; echo X', 'B/C', '', 'A.']) assert.equal(parse(s), '?');
  assert.equal(parse(' b\n'), 'B');
  assert.equal(verify(tasks[0], 'constructor'), false);
});
test('private cases never appear in feedback', () => {
  const task = { ...tasks[0], visible: [[5, 2, 3]], held: [[0, 8, 0]] };
  assert.equal(feedback(task, 'A'), '');
  assert.equal(verify(task, 'A'), false);
});
test('a retry requires feedback and positive time and never repeats twice', () => {
  assert.ok(shouldRetry('teohe', 'mismatch', 1, 1));
  for (const arm of ['pi', 'sol']) assert.ok(!shouldRetry(arm, 'mismatch', 1, 10));
  assert.ok(!shouldRetry('teohe', '', 1, 10));
  assert.ok(!shouldRetry('teohe', 'mismatch', 2, 10));
  assert.ok(!shouldRetry('teohe', 'mismatch', 1, 0));
});
test('failures count toward time and unknown usage stays unknown', () => {
  const failed: Trial = {
    task: 'stub',
    rep: 1,
    arm: 'pi',
    error: 'timeout',
    pass: false,
    turns: [],
    requests: 1,
    ms: 8,
  };
  const ok: Trial = {
    task: 'stub',
    rep: 1,
    arm: 'pi',
    error: null,
    pass: true,
    turns: [{ tokens: 10, ms: 2, choice: 'B', messages: 1 }],
    requests: 1,
    ms: 2,
  };
  const [row] = summary([failed, ok]);
  assert.equal(row.tokens, null);
  assert.equal(row.msPerPass, 10);
  assert.equal(row.attempts, 2);
  assert.equal(summary([failed])[0].msPerPass, null);
});
test('endpoint is restricted to a loopback port', () => {
  assert.throws(() => address(-1));
  assert.throws(() => address(65536));
  assert.equal(address(8000), 'http://127.0.0.1:8000/v1');
});
