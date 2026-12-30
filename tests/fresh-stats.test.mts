import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../src/fresh/stats.mts';
import { arms } from '../src/fresh/strategy.mts';
import type { FreshRow } from '../src/fresh/trial.mts';

// Synthetic accounting fixtures, never incorporated into study results.
function fixture(): FreshRow[] {
  return arms.flatMap((arm) =>
    Array.from({ length: 12 }, (_, i) => {
      const task = String(i).padStart(2, '0');
      const local = arm === 'searchOnly' || (arm === 'teohe5' && i < 4);
      const pass = arm !== 'searchOnly' && (arm === 'teohe5' || i < 10);
      const input = local ? 0 : 8,
        output = local ? 0 : 2;
      const usage = { rendered: task, text: 'x', input, output, peakBytes: 42 };
      return {
        task,
        arm,
        result: {
          input,
          output,
          answer: 'x',
          error: null,
          dev: true,
          pass,
          ms: local ? 1 : 10,
          verifyMs: 1,
          calls: Number(!local),
          checks: Number(local),
        },
        events: local ? [] : [{ kind: 'completion', data: { usage } }],
      };
    }),
  );
}

test('fresh stats include failure costs once and respect zero successes', () => {
  const { groups, pairs, contrasts } = summarize(fixture().reverse());
  const pi = groups.find((g) => g.arm === 'pi');
  const v5 = groups.find((g) => g.arm === 'teohe5');
  const search = groups.find((g) => g.arm === 'searchOnly');
  assert.equal(pi?.tokensPerPass, 12);
  assert.equal(pi?.msPerPass, 12);
  assert.equal(pi?.publicOnly, 2);
  assert.equal(v5?.tokens, 80);
  assert.equal(v5?.skipped, 4);
  assert.equal(search?.msPerPass, null);
  assert.equal(search?.tokensPerPass, null);
  assert.equal(search?.peakBytes, null);
  assert.equal(pairs.filter((p) => p.local).length, 4);
  assert.ok(pairs.every((p) => p.sameOutput && p.samePrompt));
  assert.equal(contrasts.find((c) => c.arm === 'searchOnly')?.dominates, false);
  const comparison = contrasts.find((c) => c.arm === 'pi');
  assert.equal(comparison?.wins, 2);
  assert.equal(comparison?.ties, 10);
  assert.equal(comparison?.exact, 0.5);
  assert.equal(comparison?.dominates, true);
});

test('fresh comparison rejects a regression even when average quality and costs improve', () => {
  const rows = fixture();
  const local = rows.find((r) => r.arm === 'teohe5');
  assert.ok(local);
  local.result.pass = false;
  const { pairs, contrasts } = summarize(rows);
  assert.equal(pairs[0].publicOnly, true);
  const pi = contrasts.find((c) => c.arm === 'pi');
  assert.equal(pi?.dominates, false);
  assert.equal(pi?.losses, 1);
  assert.equal(pi?.delta, 1 / 12);
});

test('fresh failed calls produce missing first comparisons and unknown token costs', () => {
  const rows = fixture();
  const pi = rows.find((r) => r.arm === 'pi');
  assert.ok(pi);
  Object.assign(pi.result, {
    error: 'timeout',
    input: null,
    output: null,
    pass: false,
    dev: false,
  });
  pi.events = [{ kind: 'completion', data: { failure: 'timeout' } }];
  const { pairs, groups, contrasts } = summarize(rows);
  assert.equal(pairs[0].samePrompt, null);
  assert.equal(pairs[0].sameOutput, null);
  assert.equal(groups.find((g) => g.arm === 'pi')?.tokensPerPass, null);
  assert.equal(contrasts.find((c) => c.arm === 'pi')?.dominates, false);
});

test('fresh design rejects duplicate, missing and unbilled trials', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /Incomplete/);
  assert.throws(() => summarize([rows[1], ...rows.slice(1)]), /duplicate/);
  rows[0].result.input = null;
  assert.throws(() => summarize(rows), /usage/);
});
