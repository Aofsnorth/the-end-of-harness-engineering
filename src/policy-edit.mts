import { getQuickJS } from 'quickjs-emscripten';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Strategy } from './contracts.mts';

const quick = await getQuickJS();
const initial = '0';
const prompts = [
  '',
  'Give just a single expression. End immediately after the expression.',
  'Check exact multiples, zero and signed inputs silently. Give the corrected expression only.',
  'Consider counterexamples to the original function. Return only one expression.',
];

function program(body: string) {
  return "function choose(failed){'use strict';return (" + body + ');}';
}
// Only the policy function is editable. Reject syntactically valid but out-of-contract changes too.
export function compilePatch(body: string): readonly [number, number] {
  if (
    body.length > 64 ||
    !body ||
    !/^(?:failed|[0-3?: ()])+$/u.test(body) ||
    !/\bfailed\b/.test(body)
  )
    throw Error('Disallowed source');
  const root = mkdtempSync(join(tmpdir(), 'teohe-policy-'));
  try {
    const file = join(root, 'policy.js');
    writeFileSync(file, program(initial), { flag: 'wx' });
    writeFileSync(file, program(body));
    const code = readFileSync(file, 'utf8');
    const evaluate = (failed: boolean) => {
      const vm = quick.newContext();
      try {
        vm.runtime.setMemoryLimit(1024 * 1024);
        vm.runtime.setMaxStackSize(128 * 1024);
        const deadline = performance.now() + 100;
        vm.runtime.setInterruptHandler(() => performance.now() > deadline);
        const result = vm.evalCode(code + '\nchoose(' + failed + ')', 'policy.js');
        if (result.error) {
          result.error.dispose();
          throw Error('Policy syntax');
        }
        try {
          if (vm.typeof(result.value) !== 'number') throw Error('Invalid policy result');
          return vm.getNumber(result.value);
        } finally {
          result.value.dispose();
        }
      } finally {
        vm.dispose();
      }
    };
    const ok = evaluate(false),
      retry = evaluate(true);
    if (ok !== 0 || !Number.isInteger(retry) || retry <= 0 || retry >= prompts.length)
      throw Error('Policy regression');
    return [ok, retry];
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export const edit: Strategy = (ctx) => revise(ctx, false);
export const template: Strategy = (ctx) => revise(ctx, true);
// A matched control spends the same proposal call and keeps the same validity gate.
// The sole intervention is whether the worker actually sees the selected instruction.
export const shadow: Strategy = (ctx) => revise(ctx, true, true);
async function revise(ctx: Parameters<Strategy>[0], structured: boolean, suppress = false) {
  const start = ctx.remaining();
  const parent = await ctx.ask('worker', ctx.task.prompt);
  const feedback = ctx.check(parent);
  const proposed = await ctx.ask(
    'evolver',
    structured
      ? [
          'Choose one reusable policy for the next programming attempt.',
          'Development result: ' + (feedback || 'passed'),
          '1 = strict syntax, 2 = boundary checks, 3 = find a counterexample.',
          'Reply with exactly one digit (1, 2, or 3).',
        ].join('\n')
      : [
          'Edit a JavaScript policy, not the task answer. Replace the return expression of ' +
            program(initial),
          'When failed is false keep 0. When true choose 1 for stricter output, 2 for boundary checks, or 3 for counterexamples.',
          'Development result: ' + (feedback || 'passed'),
          'Return only a ternary expression of the form failed ? N : 0 with N replaced by a digit. No explanation.',
        ].join('\n'),
  );
  const patch = structured
    ? /^[123]$/.test(proposed)
      ? 'failed ? ' + proposed + ' : 0'
      : ''
    : proposed;
  if (structured) ctx.record('template.selection', { proposed, patch });
  let plan: readonly [number, number] | null = null;
  try {
    plan = compilePatch(patch);
  } catch {
    plan = null;
  }
  const selected = plan?.[Number(!!feedback)] ?? 0;
  const choice = suppress ? 0 : selected;
  if (suppress) ctx.record('template.suppressed', { selected, choice });
  const candidate = await ctx.ask(
    'worker',
    [
      ctx.task.prompt,
      ...(structured
        ? [
            'Previous attempt: ' + JSON.stringify(parent),
            'Development feedback: ' + (feedback || 'Public tests passed. Verify again.'),
          ]
        : []),
      prompts[choice],
    ]
      .filter(Boolean)
      .join('\n'),
  );
  const next = ctx.check(candidate);
  const accept = plan !== null && !!feedback && !next;
  const end = ctx.remaining();
  ctx.record('evolution.decision', {
    parent: program(initial),
    patch,
    diff: plan ? '-' + program(initial) + '\n+' + program(patch) : '',
    plan,
    choice,
    feedback,
    next,
    action: accept ? 'accept' : 'rollback',
    reason: !plan
      ? 'invalid-edit'
      : accept
        ? 'improved'
        : !feedback && next
          ? 'regression'
          : 'no-gain',
    regression: !feedback && !!next,
    cost: {
      calls: start.calls - end.calls,
      ms: start.ms - end.ms,
      tokens: start.tokens - end.tokens,
    },
  });
  return accept ? candidate : parent;
}
