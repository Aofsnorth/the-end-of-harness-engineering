import type { Strategy } from './contracts.mts';
import { teohe2, teohe3, retry4 } from './adaptive.mts';
import { edit, shadow, template } from './policy-edit.mts';
import { council, solo, independent, planning, targeted, rule } from './teams/index.mts';
import { sylph, teohe, metaHarness, pareto } from './evolution/index.mts';

const retry: Strategy = async (ctx) => {
  const first = await solo(ctx);
  const reason = ctx.check(first);
  const second = await ctx.ask(
    'worker',
    [
      ctx.task.prompt,
      'Previous attempt: ' + JSON.stringify(first),
      'Development feedback: ' + (reason || 'Public tests passed. Verify again.'),
    ].join('\n'),
  );
  return !ctx.check(second) ? second : first;
};
const budgetVariant =
  (visible: boolean): Strategy =>
  async (ctx) => {
    const ask = (prompt: string) =>
      ctx.ask(
        'worker',
        visible ? prompt + '\nAvailable resources: ' + JSON.stringify(ctx.remaining()) : prompt,
      );
    const first = await ask(ctx.task.prompt);
    const feedback = ctx.check(first);
    if (!feedback || ctx.remaining().calls < 1) return first;
    return ask(
      ctx.task.prompt + '\nCheck each constraint and revise. Development feedback: ' + feedback,
    );
  };
export const registry = {
  pi: solo,
  teohe2Plain: teohe2,
  teohe3Plain: teohe3,
  retry4Plain: retry4,
  sol: solo,
  retry,
  edit,
  templatePlain: template,
  shadowPlain: shadow,
  editPlain: edit,
  retryPlain: retry,
  teohePlain: teohe,
  teohe,
  sylph,
  metaHarness,
  pareto,
  council,
  independent,
  planning,
  targeted,
  rule,
  aware: budgetVariant(true),
  hidden: budgetVariant(false),
} satisfies Record<string, Strategy>;
export type Arm = keyof typeof registry;
export function arm(x: unknown): x is Arm {
  return typeof x === 'string' && Object.hasOwn(registry, x);
}
export const usesPack = (id: Arm) => id !== 'pi' && !id.endsWith('Plain');
