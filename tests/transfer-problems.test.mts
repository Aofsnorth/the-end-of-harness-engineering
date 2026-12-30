import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmation } from '../src/confirmation/problems.mts';
import { exercises, exposed } from '../src/problems.mts';
import { inspect } from '../src/sandbox.mts';
import { gradeTransfer } from '../src/transfer/grade.mts';
import { transfer } from '../src/transfer/problems.mts';

// Trusted repairs exist only in this regression test.
const repairs: Readonly<Record<string, string>> = {
  fence: '2*(x+y)',
  score: '(3*x+y)/4',
  clip: 'Math.max(0-y,Math.min(x,y))',
  admit: 'Math.min(1,Math.max(0,x-y+1))',
  bearing: 'Math.min(Math.abs(x-y),360-Math.abs(x-y))',
  crate: 'x*x*y',
  routes: 'x*(x-1)*y',
  days: '5*x+Math.min(5,y)',
  overlap: 'Math.max(0,10-Math.abs(x-y))',
  promo: '(x-Math.floor(x/3))*y',
  draws: 'x*x/((x+y)*(x+y))',
  matrix: 'x*y-5*2',
};

test('transfer families are distinct and preserve the previous expression contract', () => {
  assert.equal(transfer.length, 12);
  const tasks = [...exercises, ...confirmation, ...transfer];
  for (const field of ['id', 'family'] as const)
    assert.equal(new Set(tasks.map((task) => task[field])).size, tasks.length);
  const template = confirmation[0].prompt.split('\n');
  for (const task of transfer) {
    assert.equal(task.split, 'test');
    assert.match(task.id, /^[a-z]+$/);
    assert.ok(Object.isFrozen(task) && Object.isFrozen(task.examples));
    assert.equal(task.examples.length, 3);
    assert.equal(new Set(task.examples.map(([x, y]) => x + ',' + y)).size, 3);
    assert.deepEqual(Object.keys(exposed(task)).sort(), ['family', 'id', 'prompt', 'references']);
    const lines = task.prompt.split('\n');
    assert.equal(lines[0], template[0]);
    assert.equal(lines[2], 'function solve(x,y) { return ' + task.original + '; }');
    assert.deepEqual(lines.slice(3), template.slice(3));
  }
});

test('all transfer originals fail publicly, trusted repairs pass twice and a public-only patch is rejected', () => {
  for (const task of transfer) {
    assert.notEqual(inspect(task, task.original), '', task.id);
    assert.equal(gradeTransfer(task, task.original), false, task.id);
    const patch = repairs[task.id];
    for (let pass = 0; pass < 2; pass++) assert.equal(gradeTransfer(task, patch), true, task.id);
    const extra = task.examples.map(([x]) => '(x-(' + x + '))').join('*');
    const overfit = '(' + patch + ')+' + extra;
    assert.equal(inspect(task, overfit), '', task.id);
    assert.equal(gradeTransfer(task, overfit), false, task.id);
  }
});

test('transfer grade accepts equivalent records but rejects changed tasks, other sets and invalid syntax', () => {
  const task = transfer[0];
  assert.equal(gradeTransfer(structuredClone(task), repairs[task.id]), true);
  assert.throws(() => gradeTransfer({ ...task, examples: [] }, repairs[task.id]), /altered/);
  assert.throws(() => gradeTransfer(confirmation[0], 'x'), /Unknown/);
  assert.equal(gradeTransfer(task, 'return 0;'), false);
});
