import test from 'node:test';
import assert from 'node:assert/strict';
import { resumeRepair } from '../src/fresh/residual.mts';
import { checkLimit } from '../src/transfer/strategies.mts';
import { alternatives } from '../src/transfer/expression.mts';

const failed = { answer: 'x+y', feedback: 'failed public test' };
const forbidden = () => {
  throw Error('Unexpected extra check');
};

test('continuation does not revisit public passes even when their final status is unknown', () => {
  const attempt = { parent: 'x+y', drafts: ['x+y'], checks: [{ answer: 'x+y', feedback: '' }] };
  assert.deepEqual(resumeRepair(attempt, forbidden), { answer: 'x+y', added: [] });
  assert.deepEqual(resumeRepair({ ...attempt, drafts: [], checks: [failed] }, forbidden).added, []);
});

test('continuation conserves the total check budget and rolls back after failure', () => {
  const attempt = { parent: 'x+y', drafts: ['x+y'], checks: Array(checkLimit - 1).fill(failed) };
  const result = resumeRepair(attempt, () => 'failed');
  assert.equal(result.answer, attempt.parent);
  assert.equal(result.added.length, 1);
  attempt.checks.push(failed);
  assert.equal(resumeRepair(attempt, forbidden).added.length, 0);
  attempt.checks.push(failed);
  assert.throws(() => resumeRepair(attempt, forbidden), /ledger/);
});

test('continuation skips checked expressions and accepts the first new public success', () => {
  const [first, second] = [...alternatives(['x+y'])];
  const attempt = {
    parent: failed.answer,
    drafts: ['return x+y;'],
    checks: [failed, { ...failed, answer: first }],
  };
  const result = resumeRepair(attempt, () => '');
  assert.deepEqual(result, { answer: second, added: [{ answer: second, feedback: '' }] });
});
