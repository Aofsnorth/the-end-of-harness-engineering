import test from 'node:test';
import assert from 'node:assert/strict';
import { js } from '../src/v6/js.mts';
import { integrateJS } from '../src/v6/phaser.mts';
import { inspect } from '../src/sandbox.mts';

test('real Phaser call sites distinguish broken and repaired expressions', () => {
  const references: Record<string, string> = {
    'js-center': '(x+y)/2',
    'js-fit': 'x/y',
    'js-progress': '(5*x+3*y)/8',
    'js-wrap': 'x%y',
  };
  for (const { task } of js) {
    const broken = integrateJS(task.id, task.original);
    assert.equal(broken.pass, false, task.id);
    assert.equal(broken.reason, 'mismatch');
    assert.ok(broken.tests >= 1);
    assert.deepEqual(
      integrateJS(task.id, references[task.id]),
      { pass: true, tests: 8, reason: null },
      task.id,
    );
  }
});

test('the supplemental check can reject a bounded patch that passed the original examples', () => {
  const c = js.find((c) => c.task.id === 'js-center');
  assert.ok(c);
  const narrow = 'Math.min(48,(x+y)/2)';
  assert.equal(inspect(c.task, narrow, [...c.task.examples, ...c.guard, ...c.held]), '');
  const result = integrateJS(c.task.id, narrow);
  assert.equal(result.pass, false);
  assert.equal(result.reason, 'mismatch');
  assert.ok(result.tests > 1);
});

test('the Phaser adapter rejects foreign tasks and unsafe candidates without running them', () => {
  for (const task of ['../js-wrap', 'constructor', '__proto__', 'py-missing'])
    assert.throws(() => integrateJS(task, 'x'), /Unknown Phaser task/);
  for (const answer of [
    '',
    'x; return y',
    'import("fs")',
    'x/*y*/',
    '() => 0',
    'module.exports(1)',
    '1'.repeat(193),
  ]) {
    assert.deepEqual(integrateJS('js-fit', answer), { pass: false, tests: 0, reason: 'format' });
  }
  assert.deepEqual(integrateJS('js-fit', 'x+('), { pass: false, tests: 1, reason: 'runtime' });
  assert.equal(integrateJS('js-fit', '0/0').pass, false);
  assert.equal(integrateJS('js-fit', 'x/y').pass, true);
});
