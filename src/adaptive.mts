import type { Context, Strategy } from './contracts.mts';
import { compilePatch } from './policy-edit.mts';

// The worker must always emit the final patch itself. Never salvage a substring of its draft.
function revision(ctx: Context, answer: string, feedback: string) {
  return [
    ctx.task.prompt,
    'Previous attempt: ' + JSON.stringify(answer),
    'Development feedback: ' + feedback,
  ].join('\n');
}

const policies = [
  '',
  'Rewrite the draft as one JavaScript expression. Remove all prose. Output only the expression.',
  'Start over. Use the failed example to check your arithmetic silently. Return one expression.',
  'Silently check boundary cases and operator precedence. Output a single corrected expression.',
];

type Mode = 'retry' | 'select' | 'guided';
async function choose(ctx: Context, feedback: string, guided: boolean) {
  const proposed = await ctx.ask(
    'evolver',
    guided
      ? [
          'Classify a failed patch. Output a single digit only.',
          '1 = format error. 2 = wrong number. 3 = special case.',
          'Error: Extra text after formula.\nDigit: 1',
          'Error: Unexpected result for positive inputs.\nDigit: 2',
          'Error: Wrong result at zero.\nDigit: 3',
          'Error: ' + feedback + '\nDigit:',
        ].join('\n')
      : [
          'Choose a repair policy for a failed JavaScript expression.',
          'Development result: ' + feedback,
          '1 = remove prose, 2 = derive anew, 3 = check boundaries.',
          'Reply with exactly one digit (1, 2, or 3).',
        ].join('\n'),
  );
  const patch = /^[123]$/.test(proposed) ? 'failed ? ' + proposed + ' : 0' : '';
  const choice = patch ? compilePatch(patch)[1] : 0;
  ctx.record('adaptive.proposal', { proposed, patch, choice, instruction: policies[choice] });
  return { patch, choice };
}

function adaptive(mode: Mode): Strategy {
  return async (ctx) => {
    const parent = await ctx.ask('worker', ctx.task.prompt);
    let feedback = ctx.check(parent);
    if (!feedback) return parent;
    const second = await ctx.ask('worker', revision(ctx, parent, feedback));
    feedback = ctx.check(second);
    if (!feedback) return second;
    if (mode === 'retry') {
      const third = await ctx.ask('worker', revision(ctx, second, feedback));
      feedback = ctx.check(third);
      if (!feedback) return third;
      const last = await ctx.ask('worker', revision(ctx, third, feedback));
      return ctx.check(last) ? parent : last;
    }
    const { patch, choice } = await choose(ctx, feedback, mode === 'guided');
    const distill =
      mode === 'guided' &&
      (choice === 1 ||
        (choice === 0 && feedback === 'Expected one allowed arithmetic expression.'));
    const prompt = distill
      ? [
          'Copy the final JavaScript formula from the note. Return exactly one expression, without any words or punctuation after it.',
          'Note: ' + JSON.stringify(second),
        ].join('\n')
      : choice === 1
        ? [policies[choice], 'Draft: ' + JSON.stringify(second), 'Expression only:'].join('\n')
        : [policies[choice], revision(ctx, second, feedback)].filter(Boolean).join('\n');
    const candidate = await ctx.ask('worker', prompt);
    const next = ctx.check(candidate);
    const accepted = choice !== 0 && !next;
    ctx.record('evolution.decision', {
      parent: '0',
      patch,
      choice,
      diff: choice ? '-0\n+' + patch : '',
      feedback,
      next,
      action: accepted ? 'accept' : 'rollback',
      reason: !choice ? 'invalid-edit' : accepted ? 'improved' : 'no-gain',
      recovery: !choice && !next,
      ...(mode === 'guided' ? { distill } : {}),
    });
    // An invalid selector invokes the fixed fallback. Its successes count as retries.
    return next ? parent : candidate;
  };
}

export const teohe2 = adaptive('select');
export const teohe3 = adaptive('guided');
export const retry4 = adaptive('retry');
