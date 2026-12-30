import type { Example, Exercise } from './problems.mts';
import { inspect } from './sandbox.mts';

// This module is held by the outer controller. Development feedback never calls it.
const held: Record<string, Example[]> = {
  stock: [
    [0, 3, 0],
    [3, 3, 0],
    [10, 4, 6],
    [0, 0, 0],
  ],
  sheets: [
    [0, 5, 0],
    [10, 5, 2],
    [11, 3, 4],
    [1, 8, 1],
  ],
  cycle: [
    [-8, 3, 1],
    [-12, 4, 0],
    [0, 5, 0],
    [17, 4, 1],
  ],
  midpoint: [
    [-8, -3, -6],
    [0, 0, 0],
    [3, 7, 5],
    [3, 2, 2],
  ],
};
export function grade(task: Exercise, answer: string) {
  if (!Object.hasOwn(held, task.id)) throw Error('Not a scored task');
  return inspect(task, answer, [...task.examples, ...held[task.id]]) === '';
}
