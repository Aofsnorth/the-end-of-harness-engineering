import { isDeepStrictEqual } from 'node:util';
import type { Example, Exercise } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { confirmation } from './problems.mts';

// The worker receives only exposed(task). Never forward these cases or their diagnostics.
const held: Readonly<Record<string, readonly Example[]>> = {
  duration: [
    [0, 0, 0],
    [0, 59, 59],
    [23, 59, 1439],
    [8, 5, 485],
    [1, 1, 61],
    [72, 30, 4350],
    [9, 0, 540],
    [100, 12, 6012],
  ],
  rook: [
    [1, 9, 8],
    [7, 1, 6],
    [2, 2, 2],
    [2, 15, 15],
    [8, 8, 14],
    [15, 2, 15],
    [109, 100, 207],
    [4, 6, 8],
  ],
  parity: [
    [0, 0, 0],
    [2, 1, 1],
    [9, 0, 1],
    [0, 7, 1],
    [2, 10, 0],
    [13, 11, 0],
    [100, 51, 1],
    [702, 302, 0],
  ],
  digit: [
    [0, 10, 0],
    [16, 16, 1],
    [255, 16, 15],
    [4, 2, 0],
    [7, 2, 1],
    [81, 9, 0],
    [80, 9, 8],
    [2026, 10, 2],
  ],
  partners: [
    [0, 0, 0],
    [1, 1, 0],
    [1, 0, 0],
    [2, 1, 1],
    [10, 9, 9],
    [100, 50, 2500],
    [22, 7, 105],
    [100, 0, 0],
  ],
  triangle: [
    [1, 1, 0.5],
    [1, 8, 4],
    [5, 7, 17.5],
    [3, 2, 3],
    [6, 12, 36],
    [13, 13, 84.5],
    [10, 1, 5],
    [101, 5, 252.5],
  ],
  wages: [
    [0, 5, 0],
    [39, 2, 78],
    [40, 25, 1000],
    [41, 1, 42],
    [70, 0, 0],
    [80, 7, 840],
    [45, 6, 300],
    [1, 100, 100],
  ],
  median: [
    [0, 0, 0],
    [5, 0, 0],
    [0, -3, 0],
    [-3, -3, -3],
    [8, 8, 8],
    [8, -9, 0],
    [-2, -6, -2],
    [7, 1, 1],
  ],
  tip: [
    [0, 50, 0],
    [95, 0, 0],
    [3, 100, 3],
    [1, 49, 0],
    [1, 50, 1],
    [1, 51, 1],
    [25, 6, 2],
    [999, 17, 170],
  ],
  series: [
    [5, 0, 0],
    [0, 0, 0],
    [-5, 1, -5],
    [0, 4, 6],
    [-6, 3, -15],
    [-2, 4, -2],
    [8, 2, 17],
    [100, 31, 3565],
  ],
  quotient: [
    [0, 7, 0],
    [-1, 10, 0],
    [1, 10, 0],
    [-54, 1, -54],
    [-29, 5, -5],
    [29, 5, 5],
    [33, 3, 11],
    [-9, 4, -2],
  ],
  mirror: [
    [0, 0, 0],
    [4, 4, 4],
    [0, -2, -4],
    [-5, -3, -1],
    [-4, 6, 16],
    [9, -1, -11],
    [17, 21, 25],
    [-10, -10, -10],
  ],
};

export function gradeConfirmation(task: Exercise, answer: string): boolean {
  const canonical = confirmation.find((x) => x.id === task.id);
  if (!canonical || !isDeepStrictEqual(canonical, task) || !Object.hasOwn(held, task.id))
    throw Error('Unknown or altered confirmation task');
  return inspect(canonical, answer, [...canonical.examples, ...held[task.id]]) === '';
}
