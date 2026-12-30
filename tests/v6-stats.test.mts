import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../src/v6/stats.mts';
import { arms } from '../src/v6/strategy.mts';
import type { V6Row } from '../src/v6/trial.mts';

// Accounting fixtures only. These values are never included in the reported benchmark.
function fixture(n = 8): V6Row[] {
  return arms.flatMap((arm) =>
    Array.from({ length: n }, (_, i) => {
      const task = 'fixture-' + i;
      const local = arm === 'local6';
      const pass = !local && (i < 4 || arm === 'teohe6');
      const usage = { text: 'x', rendered: task };
      return {
        task,
        arm,
        result: {
          input: local ? 0 : 500,
          output: local ? 0 : 12,
          ms: local ? 1 : arm === 'teohe6' ? 10 : 15,
          verifyMs: 1,
          answer: 'x',
          dev: true,
          pass,
          error: null,
          calls: Number(!local),
          checks: 3,
          cached: 1,
          guardRejected: 1,
        },
        events: local ? [] : [{ kind: 'completion', data: { usage } }],
      };
    }),
  );
}

test('V6 invests once per deployment, counts failed work and rounds break-even up', () => {
  const { groups, pairs, contrasts } = summarize(fixture().reverse(), 11);
  const v6 = groups.find((g) => g.arm === 'teohe6');
  const pi = groups.find((g) => g.arm === 'pi');
  const local = groups.find((g) => g.arm === 'local6');
  assert.equal(v6?.msPerPass, 10);
  assert.equal(v6?.chargedMsPerPass, 91 / 8);
  assert.equal(pi?.chargedMsPerPass, 30);
  assert.equal(pi?.tokensPerPass, 1024);
  assert.equal(pi?.publicOnly, 4);
  assert.equal(local?.tokens, 0);
  assert.equal(local?.skipped, 8);
  assert.equal(local?.chargedMsPerPass, null);
  assert.equal(local?.tokensPerPass, null);
  assert.equal(v6?.checks, 24);
  assert.equal(v6?.cached, 8);
  assert.equal(v6?.guardRejected, 8);
  const comp = contrasts.find((c) => c.arm === 'pi');
  assert.equal(comp?.breakEvenTasks, 3);
  assert.equal(comp?.dominates, true);
  assert.equal(comp?.exact, 0.125);
  assert.equal(comp?.ci, null);
  assert.equal(contrasts.find((c) => c.arm === 'local6')?.breakEvenTasks, null);
  assert.ok(pairs.every((p) => p.samePrompt && p.sameOutput));
});

test('equal amortized time and any per-task regression both preclude dominance', () => {
  const rows = fixture();
  assert.equal(summarize(rows, 160).contrasts.find((c) => c.arm === 'pi')?.dominates, false);
  const candidate = rows.find((r) => r.arm === 'teohe6');
  assert.ok(candidate);
  candidate.result.pass = false;
  const pi = summarize(rows, 1).contrasts.find((c) => c.arm === 'pi');
  assert.equal(pi?.losses, 1);
  assert.equal(pi?.wins, 4);
  assert.equal(pi?.dominates, false);
  assert.equal(pi?.breakEvenTasks, null);
});

test('V6 delivery checks both inclusive caps and distinguishes unknown billing', () => {
  const rows = fixture();
  const v6 = rows.filter((r) => r.arm === 'teohe6');
  v6[0].result.ms = 10000;
  v6[1].result.ms = 10001;
  v6[2].result.output = 13;
  Object.assign(v6[3].result, { error: 'provider', pass: false, input: null, output: null });
  v6[3].events = [{ kind: 'completion', data: { failure: 'provider' } }];
  v6[4].events = [{ kind: 'completion', data: { usage: { text: 'other', rendered: v6[4].task } } }];
  const { groups, pairs, contrasts } = summarize(rows, 2);
  const candidate = groups.find((g) => g.arm === 'teohe6');
  assert.equal(candidate?.short, 5);
  assert.equal(candidate?.tokens, null);
  assert.equal(candidate?.tokensPerPass, null);
  assert.equal(pairs[3].sameOutput, null);
  assert.equal(pairs[4].samePrompt, true);
  assert.equal(pairs[4].sameOutput, false);
  assert.ok(contrasts.every((c) => !c.dominates && c.breakEvenTasks === null));
});

test('V6 accepts balanced smaller matrices and rejects bad setup, missing or duplicated rows', () => {
  const rows = fixture(3);
  assert.equal(summarize(rows, 0).pairs.length, 3);
  assert.throws(() => summarize(rows, -1), /setup/);
  assert.throws(() => summarize(rows, NaN), /setup/);
  assert.throws(() => summarize([], 0), /matrix/);
  assert.throws(() => summarize(rows.slice(1), 0), /matrix/);
  assert.throws(() => summarize([rows[1], ...rows.slice(1)], 0), /pair/);
  rows[0].result.input = null;
  assert.throws(() => summarize(rows, 0), /token/);
});
