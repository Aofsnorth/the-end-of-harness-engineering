import { strict as assert } from 'node:assert';
import test from 'node:test';
import { gradeConfirmation } from '../src/confirmation/grade.mts';
import { confirmation } from '../src/confirmation/problems.mts';
import { exercises, exposed } from '../src/problems.mts';
import { inspect } from '../src/sandbox.mts';

// Trusted expressions check solvability. They are never loaded by the live runner.
const solutions: Readonly<Record<string, string>> = {
  duration: '60*x+y',
  rook: 'x+y-2',
  parity: '(x+y)%2',
  digit: 'Math.floor(x/y)%y',
  partners: 'y*(x-y)',
  triangle: 'x*y/2',
  wages: 'y*(x+Math.max(0,x-40))',
  median: 'x+y-Math.max(x,y,0)-Math.min(x,y,0)',
  tip: 'Math.floor((x*y+50)/100)',
  series: 'y*(2*x+y-1)/2',
  quotient: '(x-x%y)/y',
  mirror: '2*y-x',
};

test('confirmation problems are disjoint and match the pilot contract', () => {
  assert.equal(confirmation.length, 12);
  const all = [...exercises, ...confirmation];
  for (const key of ['id', 'family'] as const)
    assert.equal(new Set(all.map((task) => task[key])).size, all.length);
  const pilot = exercises[0].prompt.split('\n');
  for (const task of confirmation) {
    assert.equal(task.split, 'test');
    assert.ok(Object.isFrozen(task));
    assert.equal(task.examples.length, 3);
    const prompt = task.prompt.split('\n');
    assert.equal(prompt[0], pilot[0]);
    assert.equal(prompt[2], 'function solve(x,y) { return ' + task.original + '; }');
    assert.deepEqual(prompt.slice(3), pilot.slice(3));
    assert.deepEqual(Object.keys(exposed(task)).sort(), ['family', 'id', 'prompt', 'references']);
  }
});

test('each original fails publicly and each trusted repair passes twice', () => {
  for (const task of confirmation) {
    assert.notEqual(inspect(task, task.original), '', task.id);
    assert.equal(gradeConfirmation(task, task.original), false, task.id);
    for (let repeat = 0; repeat < 2; repeat++)
      assert.equal(gradeConfirmation(task, solutions[task.id]), true, task.id);
    // A crafted expression agrees on every public input and fails at different x values.
    const extra = task.examples.map(([x]) => '(x-(' + x + '))').join('*');
    const overfit = '(' + solutions[task.id] + ')+' + extra;
    assert.equal(inspect(task, overfit), '', task.id);
    assert.equal(gradeConfirmation(task, overfit), false, task.id);
  }
});

test('confirmation rejects edited inputs, unknown tasks, and invalid source', () => {
  const task = confirmation[0];
  assert.throws(() => gradeConfirmation({ ...task, examples: [] }, solutions[task.id]), /altered/);
  assert.throws(() => gradeConfirmation(exercises[0], 'x'), /Unknown/);
  assert.equal(gradeConfirmation(structuredClone(task), solutions[task.id]), true);
  assert.equal(gradeConfirmation(task, 'return 1;'), false);
});
