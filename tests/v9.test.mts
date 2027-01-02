import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha } from '../src/manifest.mts';
import { calibrate } from '../src/v6/setup.mts';
import { envelope } from '../src/v7/prompt.mts';
import type { Complete, Receipt } from '../src/v8/provider.mts';
import type { Row } from '../src/v8/trial.mts';
import { arms, evaluate, playback, system, type Slot } from '../src/v9/strategy.mts';
import { apiPlan, localKeys, locked, lockPath, summarize, traceKeys } from '../src/v9/study.mts';

test('V9 plan, lock, balanced schedule and normalized V7 system', () => {
  const plan = locked();
  assert.equal(plan.order.length, 24);
  assert.equal(new Set(plan.order.map((slot) => slot.arm + '/' + slot.task)).size, 24);
  for (const arm of arms) assert.equal(plan.order.filter((slot) => slot.arm === arm).length, 8);
  assert.equal(plan.initialChecks, 32);
  assert.equal(plan.maxCallsPerModel, plan.limits.calls * plan.tasks.length);
  assert.equal(plan.maxTokensPerModel, plan.maxCallsPerModel * plan.limits.context);
  assert.deepEqual(Object.keys(plan.baselines).sort(), [...localKeys, ...traceKeys].sort());
  for (const key of localKeys) assert.match(plan.baselines[key], /^(?:v8gpu|v8)-/);
  for (const key of traceKeys) assert.match(plan.baselines[key], /^dory-/);
  assert.match(readFileSync(lockPath, 'utf8').trim(), /^[0-9a-f]{64}$/);

  const model = 'LiquidAI/LFM3-1.7B';
  assert.equal(system('v7Hybrid', plan, model), envelope(model, '').messages[0].content);
  assert.equal(system('teohe9', plan, model), system('v7Hybrid', plan, model));
  assert.equal(system('teohe8', plan, model), plan.prompt);
  assert.notEqual(system('teohe9', plan, model), system('teohe8', plan, model));

  const api = apiPlan(plan, 'cbai/deepseek-v4.1-flash');
  assert.equal(api.maxOutput, plan.api['cbai/deepseek-v4.1-flash']);
  assert.equal(api.maxCallsPerModel, plan.apiCalls);
  assert.equal(api.maxTokensPerModel, plan.apiTokens);
  assert.deepEqual(api.order, plan.order);
  assert.throws(() => apiPlan(plan, 'unplanned/model'), /unplanned-api-model/);

  const empty = summarize([], 7);
  assert.equal(empty.kind, 'summary');
  assert.deepEqual(
    empty.groups.map((group) => group.arm),
    [...arms],
  );
  for (const group of empty.groups) {
    assert.equal(group.n, 0);
    assert.equal(group.ms, 0);
    assert.equal(group.tokens, 0);
    assert.equal(group.msPerPass, null);
    assert.equal(group.tokensPerPass, null);
  }
});

test('V9 trace playback consumes only exact ordered hash matches', async () => {
  const reply = {
    answer: 'x',
    input: 5,
    output: 2,
    cached: 0,
    model: 'm',
    finish: 'stop' as const,
  };
  const first: Receipt = {
    sent: true,
    systemHash: sha('system A'),
    systemChars: 8,
    reply,
  };
  const second: Receipt = {
    sent: true,
    systemHash: sha('system B'),
    systemChars: 8,
    reply: { ...reply, answer: 'y' },
  };
  const row = {
    arm: 'v7Hybrid',
    task: 't',
    result: {},
    events: [
      { kind: 'dispatch', data: { role: 'worker', promptHash: sha('prompt A') } },
      { kind: 'receipt', data: first },
      { kind: 'dispatch', data: { role: 'worker', promptHash: sha('prompt B') } },
      { kind: 'receipt', data: second },
    ],
  } as unknown as Row;
  const source = playback(row);
  const signal = new AbortController().signal;

  for (const [sys, prompt] of [
    ['wrong', 'prompt A'],
    ['system A', 'wrong'],
  ]) {
    const miss = await source(sys, prompt, signal);
    assert.equal(miss.sent, false);
    assert.equal(miss.error, 'trace-miss');
    assert.equal(miss.systemHash, sha(sys));
    assert.equal(miss.systemChars, sys.length);
  }
  assert.deepEqual(await source('system A', 'prompt A', signal), first);
  const replayMiss = await source('system A', 'prompt A', signal);
  assert.equal(replayMiss.sent, false);
  assert.equal(replayMiss.error, 'trace-miss');
  assert.deepEqual(await source('system B', 'prompt B', signal), second);
  assert.equal((await source('system B', 'prompt B', signal)).error, 'trace-miss');

  const wrongArm = { ...row, arm: 'teohe9' } as unknown as Row;
  assert.throws(() => playback(wrongArm), /trace-arm/);
});

test('V9 evaluate enforces the normalized system hash on sent receipts', async () => {
  const plan = locked();
  const model = 'LiquidAI/LFM3-1.7B';
  const slot: Slot = { arm: 'teohe9', task: 'js-center' };
  const program = calibrate().selected;
  const expected = system('teohe9', plan, model);
  const seen: string[] = [];
  const good: Complete = async (sys, _prompt, _signal) => {
    seen.push(sys);
    return {
      sent: true,
      systemHash: sha(sys),
      systemChars: sys.length,
      reply: {
        answer: '(x + y) / 2',
        input: 10,
        output: 5,
        cached: 0,
        model,
        finish: 'stop',
      },
    };
  };
  const row = await evaluate(plan, slot, model, program, { complete: good });
  assert.ok(seen.length > 0);
  assert.ok(seen.every((value) => value === expected));
  assert.equal(row.arm, 'teohe9');
  assert.equal(row.task, 'js-center');

  const bad: Complete = async (sys, _prompt, _signal) => ({
    sent: true,
    systemHash: sha('unexpected system'),
    systemChars: sys.length,
    reply: {
      answer: '(x + y) / 2',
      input: 10,
      output: 5,
      cached: 0,
      model,
      finish: 'stop',
    },
  });
  await assert.rejects(
    () => evaluate(plan, slot, model, program, { complete: bad }),
    /system-mismatch/,
  );
});
