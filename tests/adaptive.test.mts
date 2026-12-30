import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/controller.mts';
import { byId } from '../src/problems.mts';
import { registry, usesPack } from '../src/strategies.mts';

const task = byId('stock');
const good = 'Math.max(x-y,0)';
const bad = 'x-y';
async function simulate(
  arm: 'teohe2Plain' | 'teohe3Plain' | 'pi' | 'retry4Plain',
  answers: string[],
) {
  const prompts: string[] = [];
  assert.equal(usesPack(arm), false);
  const row = await run(task, registry[arm], {
    sol: false,
    fixture: true,
    provider: async (prompt) => {
      prompts.push(prompt);
      const answer = answers.shift();
      if (!answer) throw Error('Unexpected request');
      return { answer, tools: [], usage: null, request: null };
    },
  });
  assert.equal(row.result.error, null);
  assert.equal(answers.length, 0);
  assert.deepEqual(
    row,
    await run(task, registry[arm], { sol: false, fixture: true, events: row.events }),
  );
  return { ...row, prompts };
}
test('first prompt matches Pi, passing patches are retained without further calls', async () => {
  const pi = await simulate('pi', [good]);
  for (const arm of ['teohe2Plain', 'teohe3Plain', 'retry4Plain'] as const) {
    const a = await simulate(arm, [good]);
    assert.deepEqual(a.prompts, pi.prompts);
    assert.equal(a.result.answer, good);
    const fixed = await simulate(arm, [bad, good]);
    assert.equal(fixed.result.pass, true);
    assert.equal(fixed.result.calls, 2);
  }
});

test('guided repair records the raw classification, keeps malformed outputs rejected and identifies fallback', async () => {
  const verbose = good + ' and an explanation';
  for (const classification of ['1', '1..']) {
    const recovered = await simulate('teohe3Plain', [verbose, verbose, classification, good]);
    assert.equal(recovered.result.pass, true);
    assert.equal(recovered.result.calls, 4);
    assert.match(recovered.prompts[3], /Copy the final/);
    const decision = recovered.events.find((e) => e.kind === 'policy.evolution.decision')?.data;
    assert.ok(decision && typeof decision === 'object' && 'recovery' in decision);
    assert.equal(decision.recovery, classification !== '1');
  }
  assert.equal((await simulate('teohe3Plain', [bad, verbose, '1', verbose])).result.pass, false);
});
test('policy and plain retry share initial evidence, use at most four calls and never extract partial solutions', async () => {
  const verbose = good + ' then stop';
  const retry = await simulate('retry4Plain', [bad, verbose, bad, good]);
  for (const edit of ['1', '2', '3', '1 extra']) {
    const adapted = await simulate('teohe2Plain', [bad, verbose, edit, good]);
    assert.deepEqual(retry.prompts.slice(0, 2), adapted.prompts.slice(0, 2));
    assert.equal(adapted.result.pass, true);
    assert.equal(adapted.result.calls, 4);
    const decision = adapted.events.find((e) => e.kind === 'policy.evolution.decision')?.data;
    assert.ok(decision && typeof decision === 'object' && 'action' in decision);
    assert.equal(decision.action, edit === '1 extra' ? 'rollback' : 'accept');
  }
  const failed = await simulate('teohe2Plain', [bad, verbose, '1', verbose]);
  assert.equal(failed.result.answer, bad);
  assert.equal(failed.result.pass, false);
});
