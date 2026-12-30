import test from 'node:test';
import assert from 'node:assert/strict';
import { registry, usesPack } from '../src/strategies.mts';
import { run } from '../src/controller.mts';
import { byId } from '../src/problems.mts';
import type { Provider } from '../src/bridge.mts';

test('visible budget and hidden control share enforcement, differ only in observation', async () => {
  const prompts: string[] = [];
  const provider: Provider = async (prompt) => {
    prompts.push(prompt);
    return { answer: 'x-y', tools: [], usage: null, request: null };
  };
  for (const arm of ['hidden', 'aware'] as const) {
    const trial = await run(byId('stock'), registry[arm], { sol: true, fixture: true, provider });
    assert.equal(trial.result.calls, 2);
    assert.equal(trial.result.pass, false);
    assert.deepEqual(
      await run(byId('stock'), registry[arm], { sol: true, fixture: true, events: trial.events }),
      trial,
    );
  }
  for (let i = 0; i < 2; i++) {
    assert.ok(!prompts[i].includes('Available resources'));
    assert.ok(prompts[i + 2].startsWith(prompts[i] + '\nAvailable resources:'));
  }
});

test('a constrained proposal must be an exact digit and cannot bank a lucky retry', async () => {
  for (const [choice, passed] of [
    ['1', true],
    ['1 # follow', false],
    ['3()', false],
  ] as const) {
    const responses = ['x-y', choice, 'Math.max(0,x-y)'];
    const row = await run(byId('stock'), registry.templatePlain, {
      sol: false,
      fixture: true,
      provider: async () => ({
        answer: responses.shift() ?? '',
        usage: null,
        request: null,
        tools: [],
      }),
    });
    assert.equal(row.result.pass, passed);
    assert.equal(row.result.calls, 3);
  }
  assert.equal(usesPack('editPlain'), false);
  assert.equal(usesPack('edit'), true);
});

test('matched control hides only the selected instruction and keeps the same decision gate', async () => {
  for (const [initial, proposal, expected, changed] of [
    ['x-y', '2', true, true],
    ['x-y', '2.', false, false],
    ['Math.max(x-y,0)', '3', true, false],
  ] as const) {
    const prompts: string[][] = [];
    for (const arm of ['shadowPlain', 'templatePlain'] as const) {
      assert.equal(usesPack(arm), false);
      const requests: string[] = [];
      const replies = [initial, proposal, 'Math.max(x-y,0)'];
      const trial = await run(byId('stock'), registry[arm], {
        fixture: true,
        sol: false,
        provider: async (prompt) => {
          requests.push(prompt);
          return { answer: replies.shift() ?? '', usage: null, request: null, tools: [] };
        },
      });
      assert.equal(trial.result.calls, 3);
      assert.equal(trial.result.pass, expected);
      assert.deepEqual(
        await run(byId('stock'), registry[arm], {
          sol: false,
          fixture: true,
          events: trial.events,
        }),
        trial,
      );
      prompts.push(requests);
    }
    const [control, active] = prompts;
    assert.deepEqual(control.slice(0, 2), active.slice(0, 2));
    assert.ok(control[2].includes('Development feedback:'));
    assert.equal(
      active[2],
      control[2] +
        (changed
          ? '\nCheck exact multiples, zero and signed inputs silently. Give the corrected expression only.'
          : ''),
    );
  }
});
