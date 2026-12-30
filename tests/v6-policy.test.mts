import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, patches } from '../src/v6/edits.mts';
import { evolve, parent, type Sample } from '../src/v6/evolve.mts';
import { calibrate } from '../src/v6/setup.mts';
import { registry } from '../src/v6/strategy.mts';
import { development, findCase, grade } from '../src/v6/grade.mts';
import { frozen, identity } from '../src/v6/protocol.mts';
import { trial } from '../src/v6/trial.mts';
import { checkLimit } from '../src/transfer/strategies.mts';
import { fresh } from '../src/fresh/problems.mts';
import type { Context } from '../src/contracts.mts';

function fixture(original: string, accept: (patch: string) => boolean, drafts: string[]) {
  const evidence = { calls: 0, checks: 0, decisions: [] as unknown[], prompts: [] as string[] };
  const ctx: Context = {
    task: {
      id: 'synthetic',
      family: 'arbitrary',
      references: [],
      prompt: 'function solve(x,y) { return ' + original + '; }',
    },
    remaining: () => ({ calls: 4 - evidence.calls, ms: 3000, tokens: 4096, active: 0 }),
    record(event, detail) {
      if (event === 'decision') evidence.decisions.push(detail);
    },
    check(patch) {
      evidence.checks++;
      return accept(patch) ? '' : 'public failure';
    },
    async ask(role, prompt) {
      assert.equal(role, 'worker');
      assert.ok(evidence.calls < drafts.length, 'Unexpected extra call');
      evidence.prompts.push(prompt);
      return drafts[evidence.calls++];
    },
  };
  return { evidence, ctx };
}

test('edit grammar rejects duplication or arbitrary policy code', () => {
  for (const text of ['', parent + ' eval', 'wrap swap mutation swap', 'mutation wrap swap eval()'])
    assert.throws(() => compile(text), /Invalid edit/);
  const proposals = [...patches('x+y', compile(parent))];
  assert.equal(proposals.length, new Set(proposals).size);
  assert.ok(!proposals.includes('x+y'));
});

test('calibration uses development only and restores the parent when validation costs rise', () => {
  const evidence = calibrate();
  assert.equal(evidence.accept, false);
  assert.equal(evidence.selected, parent);
  assert.ok(evidence.diff.length > 0);
  assert.ok(evidence.validation.candidate.checks > evidence.validation.baseline.checks);
  const train: Sample = {
    id: 'train',
    original: 'x-y',
    split: 'train',
    check: (patch) => patch === 'Math.abs(x-y)',
  };
  const val: Sample = { ...train, id: 'val', split: 'validation' };
  const accepted = evolve([train, val]);
  assert.ok(accepted.accept && accepted.selected !== parent);
  assert.throws(() => evolve([train, { ...val, id: train.id }]), /split/);
  assert.throws(
    () => evolve([train, val, { ...train, id: 'hidden', split: 'test' as 'train' }]),
    /split/,
  );
});

test('V6 can solve before inference and never asks when in local control mode', async () => {
  const { ctx, evidence } = fixture('x-y', (x) => x === 'Math.abs(x-y)', []);
  const strategy = registry(parent);
  assert.equal(await strategy.teohe6(ctx), 'Math.abs(x-y)');
  assert.equal(evidence.calls, 0);
  const local = fixture('x+y', () => false, []);
  assert.equal(await strategy.local6(local.ctx), 'x+y');
  assert.equal(local.evidence.calls, 0);
});

test('V6 repairs model drafts before retry and verifies normalized feedback', async () => {
  const { ctx, evidence } = fixture('x+y', (x) => x.replaceAll(' ', '') === '((x*y)/(x+y))', [
    'return Math.ceil((x*y)/(x+y));',
  ]);
  const answer = await registry(parent).teohe6(ctx);
  assert.equal(answer.replaceAll(' ', ''), '((x*y)/(x+y))');
  assert.equal(evidence.calls, 1);
  const fallback = fixture('x-y', (x) => x === '7', ['return 123;', 'return 7;']);
  assert.equal(await registry(parent).teohe6(fallback.ctx), '7');
  assert.match(fallback.evidence.prompts[1], /Previous attempt: "123"/);
});

test('repeated failures stop after two requests while distinct failures get four', async () => {
  for (const replies of [
    ['return x;', 'return x;'],
    ['x', 'y', 'x', 'y'],
  ]) {
    const { ctx, evidence } = fixture('x+y+x+y+x+y+x+y', () => false, replies);
    assert.equal(await registry(parent).teohe6(ctx), replies[0]);
    assert.equal(evidence.calls, replies.length);
    assert.ok(evidence.checks <= checkLimit);
    assert.equal(evidence.decisions.length, 1);
  }
});

test('the old snap shortcut is rejected by independent public edge probes in a diagnostic', () => {
  const task = fresh.find((t) => t.id === 'snap');
  assert.ok(task);
  const answer = 'Math.floor((x+1)/y)*y';
  assert.equal(development({ task, guard: [] }, answer).feedback, '');
  const checked = development({ task, guard: [[13, 8, 16]] }, answer);
  assert.equal(checked.rejected, true);
  assert.match(checked.feedback, /solve\(13,8\)/);
});

test('known profiles and optional extensions are separate and altered final cases are rejected', () => {
  const plan = frozen();
  assert.equal(plan.order.length, 56);
  assert.equal(new Set(plan.order.map((s) => s.task + '/' + s.arm)).size, 56);
  assert.equal(identity('lfm3', plan).phase, 'exploratory');
  assert.equal(identity('qwen-coder', plan).phase, 'extension');
  assert.throws(() => identity('../lfm3', plan));
  assert.throws(() => grade({ ...findCase(plan.tasks[0]), held: [] }, '1'), /Changed/);
});

test('a provider failure remains failed with unknown cost and replays offline', async () => {
  const plan = frozen();
  const slot = { task: plan.tasks[0], arm: 'pi' as const };
  const row = await trial(slot, plan.profiles.lfm3, parent, {
    provider: async () => {
      throw Error('unavailable');
    },
  });
  assert.equal(row.result.error, 'provider');
  assert.equal(row.result.pass, false);
  assert.equal(row.result.input, null);
  assert.deepEqual(await trial(slot, plan.profiles.lfm3, parent, { events: row.events }), row);
  await assert.rejects(trial(slot, plan.profiles.lfm3, parent, { events: row.events.slice(1) }));
});
