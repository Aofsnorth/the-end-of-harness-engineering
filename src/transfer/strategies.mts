import type { Context, Strategy } from '../contracts.mts';
import { retry4 } from '../adaptive.mts';
import { firstExpression, alternatives } from './expression.mts';

export const checkLimit = 64;
export const repairLimit = checkLimit - 8;

function original(ctx: Context) {
  const code = /function\s+solve\s*\([^)]*\)\s*\{\s*return\s+([^;]+);/.exec(ctx.task.prompt)?.[1];
  return code ? firstExpression(code) : null;
}

function repair(ctx: Context, drafts: string[], parent: string) {
  const initial = original(ctx);
  const seeds = initial ? [...drafts, initial] : drafts;
  let attempts = 0;
  for (const candidate of alternatives(seeds)) {
    if (attempts >= repairLimit || ctx.remaining().ms === 0) break;
    attempts++;
    if (!ctx.check(candidate)) {
      ctx.record('repair.result', { route: 'edit', attempts, seeds, answer: candidate });
      return candidate;
    }
  }
  ctx.record('repair.result', { route: 'rollback', attempts, seeds, answer: parent });
  return parent;
}

function withRepair(search: boolean): Strategy {
  return async (ctx) => {
    const seeds: string[] = [];
    let accepted: string | undefined;
    // Keep the original retry prompt and feedback on failure. Only a passing patch can stop it.
    const parent = await retry4({
      ...ctx,
      check(raw) {
        const reason = ctx.check(raw);
        if (!reason) {
          accepted = raw;
          ctx.record('repair.result', { route: 'raw', answer: raw });
          return '';
        }
        const candidate = firstExpression(raw);
        if (candidate !== null) {
          seeds.push(candidate);
          if (candidate !== raw) {
            const passed = !ctx.check(candidate);
            ctx.record('repair.format', { raw, candidate, passed });
            if (passed) {
              accepted = candidate;
              ctx.record('repair.result', { route: 'format', answer: candidate });
              return '';
            }
          }
        }
        return reason;
      },
    });
    if (accepted !== undefined) return accepted;
    if (search) return repair(ctx, seeds, parent);
    ctx.record('repair.result', { route: 'rollback', attempts: 0, seeds, answer: parent });
    return parent;
  };
}

const searchOnly: Strategy = async (ctx) => repair(ctx, [], original(ctx) ?? '');
export const strategies = {
  retry4,
  formatRetry: withRepair(false),
  teohe4: withRepair(true),
  searchOnly,
};
export type Arm = keyof typeof strategies;
