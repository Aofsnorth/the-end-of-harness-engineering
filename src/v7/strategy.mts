import type { Context } from '../contracts.mts';
import { firstExpression } from '../transfer/expression.mts';
import { repairLimit } from '../transfer/strategies.mts';
import { compile, patches } from '../v6/edits.mts';
import type { Policy } from './policy.mts';
import type { Trigger } from './prompt.mts';

export type Request = (prompt: string, trigger: Trigger) => Promise<string>;
type Worker = Pick<Context, 'check' | 'remaining' | 'record'> & {
  read: () => string;
  request: Request;
};

// Round-robin traversal shares one finite check allowance across all draft seeds.
function frontier(worker: Worker, program: string) {
  const operators = compile(program);
  const seeds = new Set<string>();
  const tested = new Set<string>();
  const queue: Iterator<string>[] = [];
  let checks = 0;
  return {
    seed(value: string) {
      if (!seeds.has(value)) queue.unshift(patches(value, operators));
      seeds.add(value);
    },
    observed(value: string) {
      tested.add(value);
    },
    scan(limit: number) {
      while (checks < limit && queue.length) {
        if (!worker.remaining().ms) throw Error('timeout');
        const g = queue.shift();
        if (!g) break;
        const next = g.next();
        if (next.done) continue;
        queue.push(g);
        if (tested.has(next.value)) continue;
        tested.add(next.value);
        checks++;
        if (!worker.check(next.value)) return next.value;
      }
      return undefined;
    },
  };
}

export async function repair(worker: Worker, original: string, program: string, policy: Policy) {
  const base = worker.read();
  const next = frontier(worker, program);
  next.seed(original);
  const early = next.scan(policy.initialChecks);
  if (early !== undefined) return early;
  const turns = worker.remaining().calls;
  const step = Math.floor((repairLimit - policy.initialChecks) / turns);
  let revision = base;
  let trigger: Trigger = 'initial';
  let previous: string | undefined;
  let parent = original;
  for (let i = 1; i <= turns; i++) {
    const raw = await worker.request(revision, trigger);
    if (i === 1) parent = raw;
    next.observed(raw);
    let feedback = worker.check(raw);
    if (!feedback) return raw;
    const parsed = firstExpression(raw);
    if (parsed !== null) {
      if (parsed !== raw) {
        next.observed(parsed);
        feedback = worker.check(parsed);
        if (!feedback) return parsed;
      }
      next.seed(parsed);
    }
    trigger = parsed === null || parsed !== raw ? 'format' : 'counterexample';
    const draft = parsed ?? raw;
    const key = JSON.stringify([draft, feedback]);
    const final = previous === key || i === turns;
    worker.record('revise', { i, trigger, final });
    const local = next.scan(final ? repairLimit : policy.initialChecks + i * step);
    if (local !== undefined) return local;
    if (final) break;
    previous = key;
    revision = [
      base,
      'Previous attempt: ' + JSON.stringify(draft),
      'Development feedback: ' + feedback,
    ].join('\n');
  }
  return parent;
}
