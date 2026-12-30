import test from 'node:test';
import assert from 'node:assert/strict';
import { exercises, byId, exposed } from '../src/problems.mts';
import { inspect, source } from '../src/sandbox.mts';
import { grade } from '../src/evaluator.mts';

test('sandbox starts from a failing source and verifies independent patches twice', () => {
  for (const task of exercises) assert.notEqual(inspect(task, task.original), '');
  for (const [id, answer] of Object.entries({
    stock: 'Math.max(0,x-y)',
    sheets: 'Math.ceil(x/y)',
    cycle: '((x%y)+y)%y',
    midpoint: 'Math.floor((x+y)/2)',
  })) {
    for (let i = 0; i < 2; i++) {
      const task = byId(id);
      assert.equal(grade(task, task.original), false);
      assert.equal(grade(task, answer), true);
    }
  }
});
test('public success can fail private checks, with no disclosure', () => {
  const task = byId('sheets');
  const overfit = 'Math.min(3,Math.ceil(x/y))';
  assert.equal(inspect(task, overfit), '');
  assert.equal(grade(task, overfit), false);
  assert.deepEqual(Object.keys(exposed(task)), ['id', 'family', 'prompt', 'references']);
  assert.throws(() => grade(byId('distance'), 'x'));
});
test('reject escape attempts, comments, malformed syntax and nonfinite values', () => {
  for (const s of [
    'process.exit()',
    "import('fs')",
    "x); fetch('x')",
    'x//y',
    'x/**/y',
    'x'.repeat(193),
    'x.constructor',
    'x=>0',
  ])
    assert.throws(() => source(s));
  for (const s of ['x/0', 'Math.abs(', 'xy', '0/0']) assert.ok(inspect(byId('stock'), s));
});
