import assert from 'node:assert/strict';
import test from 'node:test';
import { alternatives, firstExpression } from '../src/transfer/expression.mts';
import { strategies, type Arm, checkLimit } from '../src/transfer/strategies.mts';
import { byId, exposed } from '../src/problems.mts';
import { inspect } from '../src/sandbox.mts';

test('format recovery uses only the initial expression and never executes prose', () => {
  for (const s of ['return x+y;', 'x+y\nwhy', 'x+y // note', '```js\nx+y\n```', 'x+y</tag>words']) {
    assert.equal(firstExpression(s), 'x+y');
  }
  for (const s of ['The answer is x+y', 'process.exit(1)', '\n', 'evil; evil']) {
    assert.equal(firstExpression(s), null);
  }
  const patches = [...alternatives(['x + y', 'x+y'])];
  assert.ok(patches.some((s) => s.replaceAll(' ', '') === 'x-y'));
  assert.equal(patches.length, new Set(patches).size);
  assert.deepEqual(patches, [...alternatives(['x + y'])]);
});

async function simulate(arm: Arm, reply: string) {
  const task = byId('sheets');
  let calls = 0,
    checks = 0;
  const answer = await strategies[arm]({
    task: exposed(task),
    ask: async () => {
      calls++;
      return reply;
    },
    record: () => {},
    check: (s) => {
      checks++;
      return inspect(task, s);
    },
    remaining: () => ({ ms: 1000, calls: 4 - calls, tokens: 16384, active: 0 }),
  });
  assert.ok(checks <= checkLimit && calls <= 4);
  return { calls, pass: !inspect(task, answer) };
}
test('controls isolate formatting, local edits and search without model calls', async () => {
  const correct = 'Math.ceil(x/y)';
  for (const arm of ['retry4', 'formatRetry', 'teohe4'] as const)
    assert.deepEqual(await simulate(arm, correct), { calls: 1, pass: true });
  assert.deepEqual(await simulate('retry4', correct + ' // done'), { calls: 4, pass: false });
  assert.deepEqual(await simulate('formatRetry', correct + ' // done'), { calls: 1, pass: true });
  assert.deepEqual(await simulate('formatRetry', 'Math.floor(x/y)'), { calls: 4, pass: false });
  assert.deepEqual(await simulate('teohe4', 'Math.floor(x/y)'), { calls: 4, pass: true });
  assert.deepEqual(await simulate('searchOnly', ''), { calls: 0, pass: true });
});
