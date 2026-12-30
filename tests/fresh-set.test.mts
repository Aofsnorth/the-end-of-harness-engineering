import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { challengeCases } from '../src/fresh/challenge.mts';
import { confirmation } from '../src/confirmation/problems.mts';
import { gradeFresh } from '../src/fresh/grade.mts';
import { fresh } from '../src/fresh/problems.mts';
import { exercises, exposed } from '../src/problems.mts';
import { inspect } from '../src/sandbox.mts';
import { transfer } from '../src/transfer/problems.mts';

// Test-only reference expressions. The evaluator has independently tabulated values.
const repairs: Readonly<Record<string, string>> = {
  seat: '12*(x-1)+y',
  pad: 'Math.ceil(x/y)*y-x',
  pipe: 'x+y-1',
  frames: 'Math.max(0,1+Math.floor((x-y)/3))',
  circuit: 'x*y/(x+y)',
  slope: '(y-x)/8',
  multiples: 'Math.floor(y/5)-Math.ceil(x/5)+1',
  snap: 'Math.floor((2*x+y-1)/(2*y))*y',
  loss: '(x*x+y*y)/2',
  derivative: '12*x+4*y',
  quote: 'x+2*y+2',
  jobs: 'Math.max(Math.max(x,y,6),x+y+6-Math.max(x,y,6))',
};

test('fresh exercises extend the frozen prompt contract with twelve distinct families', () => {
  const tasks = [...exercises, ...confirmation, ...transfer, ...fresh];
  assert.equal(fresh.length, 12);
  for (const field of ['id', 'family'] as const)
    assert.equal(new Set(tasks.map((t) => t[field])).size, tasks.length);
  const template = transfer[0].prompt.split('\n');
  for (const task of fresh) {
    assert.match(task.id, /^[a-z]+$/);
    assert.equal(task.split, 'test');
    assert.equal(task.examples.length, 3);
    assert.ok(
      Object.isFrozen(task) &&
        Object.isFrozen(task.examples) &&
        task.examples.every(Object.isFrozen),
    );
    assert.deepEqual(Object.keys(exposed(task)).sort(), ['family', 'id', 'prompt', 'references']);
    const lines = task.prompt.split('\n');
    assert.equal(lines[0], template[0]);
    assert.equal(lines[2], 'function solve(x,y) { return ' + task.original + '; }');
    assert.deepEqual(lines.slice(3), template.slice(3));
  }
});

test('all fresh bugs are observable and only public cases cannot establish correctness', () => {
  for (const task of fresh) {
    assert.notEqual(inspect(task, task.original), '', task.id);
    assert.equal(gradeFresh(task, task.original), false, task.id);
    const repaired = repairs[task.id];
    assert.equal(gradeFresh(task, repaired), true, task.id);
    const extra = task.examples.map(([x]) => '(x-(' + x + '))').join('*');
    const overfit = '(' + repaired + ')+' + extra;
    assert.equal(inspect(task, overfit), '', task.id);
    assert.equal(gradeFresh(task, overfit), false, task.id);
  }
});

test('fresh grading checks the entire task and rejects foreign tasks and malformed code', () => {
  const task = fresh[0];
  assert.equal(gradeFresh(structuredClone(task), repairs[task.id]), true);
  assert.throws(() => gradeFresh({ ...task, examples: [] }, repairs[task.id]), /altered/);
  assert.throws(() => gradeFresh(transfer[0], 'x'), /Unknown/);
  assert.equal(gradeFresh(task, 'return 0;'), false);
});

test('the extra diagnostic has 768 independent inputs outside the scored examples', () => {
  const source = readFileSync('src/fresh/grade.mts', 'utf8');
  for (const task of fresh) {
    const block = source.split('  ' + task.id + ': [')[1].split('\n  ],')[0];
    const held = [...block.matchAll(/\[(-?\d+), (-?\d+), /g)].map((m) => m[1] + ',' + m[2]);
    assert.equal(held.length, 8);
    const cases = challengeCases(task.id);
    const inputs = [...task.examples, ...cases].map(([x, y]) => x + ',' + y);
    assert.equal(cases.length, 64);
    assert.equal(new Set([...held, ...inputs]).size, 75);
    assert.equal(inspect(task, repairs[task.id], cases), '', task.id);
    // A patch tailored to a small domain can pass the reference suite but fail at scale.
    if (task.id === 'seat') {
      const narrow = 'Math.min(1200,12*(x-1)+y)';
      assert.ok(gradeFresh(task, narrow));
      assert.notEqual(inspect(task, narrow, cases), '');
    }
  }
});
