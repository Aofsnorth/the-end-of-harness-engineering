import { inspect } from '../sandbox.mts';
import { isDeepStrictEqual } from 'node:util';
import type { Case } from './cases.mts';
import { js } from './js.mts';
import { py } from './py.mts';

export const cases = Object.freeze([...js, ...py]);

export function findCase(id: string) {
  const item = cases.find((c) => c.task.id === id);
  if (!item) throw Error('Unknown V6 case');
  return item;
}

export function development({ task, guard }: Pick<Case, 'task' | 'guard'>, answer: string) {
  const publicFailure = inspect(task, answer);
  if (publicFailure) return { feedback: publicFailure, rejected: false };
  const feedback = inspect(task, answer, guard);
  return { feedback, rejected: !!feedback };
}

export function grade(item: Case, answer: string) {
  const canonical = findCase(item.task.id);
  if (!isDeepStrictEqual(item, canonical)) throw Error('Changed V6 evaluator input');
  return !inspect(canonical.task, answer, [
    ...canonical.task.examples,
    ...canonical.guard,
    ...canonical.held,
  ]);
}
