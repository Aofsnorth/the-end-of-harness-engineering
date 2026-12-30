import type { Context, Strategy } from '../contracts.mts';
import { alternatives, firstExpression } from '../transfer/expression.mts';
import { repairLimit, strategies } from '../transfer/strategies.mts';

// Only the original expression in the public prompt can seed this gate.
// Reject ambiguity and incomplete scans, including a timeout or a truncated neighborhood.
function screen(ctx: Context) {
  const code = /function\s+solve\s*\([^)]*\)\s*\{\s*return\s+([^;]+);/.exec(ctx.task.prompt)?.[1];
  const initial = code && firstExpression(code);
  let attempts = 0;
  let unique: string | null = null;
  if (!initial) return { route: 'unavailable', attempts, answer: null };
  for (const patch of alternatives([initial])) {
    if (attempts >= repairLimit || ctx.remaining().ms === 0)
      return { route: 'incomplete', attempts, answer: null };
    attempts++;
    if (ctx.check(patch)) continue;
    if (unique !== null) return { route: 'ambiguous', attempts, answer: null };
    unique = patch;
  }
  return { route: unique === null ? 'none' : 'unique', attempts, answer: unique };
}

export const teohe5: Strategy = async (ctx) => {
  const decision = screen(ctx);
  ctx.record('screen', decision);
  return decision.answer ?? strategies.formatRetry(ctx);
};

const pi: Strategy = (ctx) => ctx.ask('worker', ctx.task.prompt);
export const methods = { pi, ...strategies, teohe5 };
export type Arm = keyof typeof methods;
export const arms = Object.keys(methods) as Arm[];
