import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Context } from '../src/contracts.mts';
import { alternatives } from '../src/transfer/expression.mts';
import { checkLimit, repairLimit } from '../src/transfer/strategies.mts';
import { teohe5 } from '../src/fresh/strategy.mts';
import { frozen } from '../src/fresh/protocol.mts';
import { readFresh, verifyFresh } from '../src/fresh/study.mts';

// Synthetic checker exercises the decision rule only. No model performance is inferred.
function fixture(original: string, accept: string[], replies = ['return 7;']) {
  const prompt = 'function solve(x,y) { return ' + original + '; }';
  const trace = { calls: 0, checks: 0, decisions: [] as unknown[] };
  const ctx: Context = {
    task: { id: 'fixture', family: 'arbitrary', prompt, references: [] },
    remaining: () => ({ calls: 4 - trace.calls, ms: 100, tokens: 1000, active: 0 }),
    check(answer) {
      trace.checks++;
      return accept.includes(answer) ? '' : 'failed';
    },
    async ask(_role, text) {
      if (!trace.calls) assert.equal(text, prompt);
      const answer = replies[trace.calls++];
      assert.notEqual(answer, undefined);
      return answer;
    },
    record(event, detail) {
      if (event === 'screen') trace.decisions.push(detail);
    },
  };
  return { ctx, trace };
}

test('a single public repair after exhaustive screening skips the model', async () => {
  const edits = [...alternatives(['x+y'])];
  const { ctx, trace } = fixture('x+y', [edits[0]]);
  assert.equal(await teohe5(ctx), edits[0]);
  assert.equal(trace.calls, 0);
  assert.equal(trace.checks, edits.length);
  assert.deepEqual(trace.decisions, [
    { route: 'unique', attempts: edits.length, answer: edits[0] },
  ]);
});

test('two plausible patches trigger the unchanged format-aware fallback', async () => {
  const edits = [...alternatives(['x+y'])];
  const { ctx, trace } = fixture('x+y', [edits[0], edits[1], '7']);
  assert.equal(await teohe5(ctx), '7');
  assert.equal(trace.calls, 1);
  assert.equal(trace.checks, 4);
  assert.deepEqual(trace.decisions, [{ route: 'ambiguous', attempts: 2, answer: null }]);
});

test('a partial search cannot certify uniqueness or consume the revision reserve', async () => {
  const initial = 'x+y+x+y+x+y+x+y+x+y';
  const first = [...alternatives([initial])][0];
  const { ctx, trace } = fixture(initial, [first], Array(4).fill('return 7;'));
  assert.equal(await teohe5(ctx), 'return 7;');
  assert.equal(trace.calls, 4);
  assert.equal(trace.checks, checkLimit);
  assert.deepEqual(trace.decisions, [{ route: 'incomplete', attempts: repairLimit, answer: null }]);
});

test('a prompt without an eligible expression uses the same fallback', async () => {
  const { ctx, trace } = fixture('external()', ['7']);
  assert.equal(await teohe5(ctx), '7');
  assert.deepEqual(trace.decisions, [{ route: 'unavailable', attempts: 0, answer: null }]);
});

test('fresh protocol binds all 72 slots, two profiles and the held-out evaluator', () => {
  const plan = frozen();
  assert.equal(new Set(plan.order.map((s) => s.task + '/' + s.arm)).size, 72);
  assert.equal(plan.order.length, 72);
  assert.equal(plan.profiles.lfm3.sampling, 'greedy');
  assert.equal(plan.profiles.nanbeige.sampling, 'greedy');
  assert.match(plan.locked['src/fresh/grade.mts'], /^[a-f0-9]{64}$/);
});

test('fresh replay rejects altered order, grades, model identity and sampling', async () => {
  const file = 'data/fresh/nanbeige.jsonl';
  const { rows } = await readFresh(file);
  assert.equal(rows.length, 72);
  const [head, first, second, ...rest] = readFileSync(file, 'utf8').trimEnd().split(/\r?\n/);
  const slot = JSON.parse(first);
  const header = JSON.parse(head);
  slot.result.pass = !slot.result.pass;
  await assert.rejects(
    verifyFresh([head, JSON.stringify(slot), second, ...rest].join('\n')),
    /mismatch/,
  );
  await assert.rejects(verifyFresh([head, second, first, ...rest].join('\n')));
  await assert.rejects(verifyFresh([head, second, ...rest].join('\n')), /count/);
  for (const delta of [{ model: 'another' }, { effectiveMode: 'sample' }]) {
    const altered = { ...header, engine: { ...header.engine, ...delta } };
    await assert.rejects(verifyFresh([JSON.stringify(altered), first, second, ...rest].join('\n')));
  }
});
