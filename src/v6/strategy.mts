import type { Strategy } from '../contracts.mts';
import { methods } from '../fresh/strategy.mts';
import { firstExpression } from '../transfer/expression.mts';
import { repairLimit } from '../transfer/strategies.mts';
import { limits } from '../transfer/trial.mts';
import { compile, patches } from './edits.mts';
import { initialChecks } from './evolve.mts';

export const arms = [
  'pi',
  'retry4',
  'formatRetry',
  'teohe4',
  'teohe5',
  'local6',
  'teohe6',
] as const;
export type Arm = (typeof arms)[number];

function adaptive(program: string, model: boolean): Strategy {
  const order = compile(program);
  return async (ctx) => {
    const initial = /function\s+solve\s*\([^)]*\)\s*\{\s*return\s+([^;]+);/.exec(
      ctx.task.prompt,
    )?.[1];
    if (!initial) throw Error('Missing repair expression');
    const pool: Generator<string>[] = [];
    const expanded = new Set<string>();
    const seen = new Set<string>();
    let attempts = 0;
    function add(seed: string) {
      if (expanded.has(seed)) return;
      expanded.add(seed);
      pool.unshift(patches(seed, order));
    }
    function search(ceiling: number) {
      while (pool.length && attempts < ceiling && ctx.remaining().ms > 0) {
        const next = pool.shift();
        if (!next) break;
        const item = next.next();
        if (item.done) continue;
        pool.push(next);
        if (seen.has(item.value)) continue;
        attempts++;
        seen.add(item.value);
        if (!ctx.check(item.value)) return item.value;
      }
      return null;
    }
    function finish(route: string, answer: string) {
      ctx.record('decision', { route, attempts, answer });
      return answer;
    }
    add(initial);
    const early = search(model ? initialChecks : repairLimit);
    if (early !== null) return finish('initial', early);
    if (!model) return finish('rollback', initial);
    let previous: string | undefined;
    let parent = initial;
    let prompt = ctx.task.prompt;
    const step = Math.floor((repairLimit - initialChecks) / limits.calls);
    for (let turn = 1; turn <= limits.calls; turn++) {
      if (ctx.remaining().ms === 0) throw Error('timeout');
      const raw = await ctx.ask('worker', prompt);
      if (turn === 1) parent = raw;
      let feedback = ctx.check(raw);
      seen.add(raw);
      if (!feedback) return finish('raw', raw);
      const draft = firstExpression(raw);
      if (draft !== null) {
        if (draft !== raw) {
          feedback = ctx.check(draft);
          seen.add(draft);
          if (!feedback) return finish('format', draft);
        }
        add(draft);
      }
      const key = JSON.stringify([draft ?? raw, feedback]);
      const repeat = previous === key;
      const final = repeat || turn === limits.calls;
      const edit = search(final ? repairLimit : initialChecks + turn * step);
      ctx.record('revision', { turn, repeat, attempts, feedback });
      if (edit !== null) return finish('edit', edit);
      if (final) return finish(repeat ? 'stalled' : 'rollback', parent);
      previous = key;
      prompt = [
        ctx.task.prompt,
        'Previous attempt: ' + JSON.stringify(draft ?? raw),
        'Development feedback: ' + feedback,
      ].join('\n');
    }
    throw Error('Unexpected trial limit');
  };
}
export function registry(program: string): Record<Arm, Strategy> {
  return {
    pi: methods.pi,
    retry4: methods.retry4,
    formatRetry: methods.formatRetry,
    teohe4: methods.teohe4,
    teohe5: methods.teohe5,
    local6: adaptive(program, false),
    teohe6: adaptive(program, true),
  };
}
