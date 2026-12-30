import { isDeepStrictEqual } from 'node:util';
import type { Example, Exercise } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { transfer } from './problems.mts';

// Each case is [x, y, expected]. No reference program is available to a worker.
type EightCases = readonly [Example, Example, Example, Example, Example, Example, Example, Example];
const held: Readonly<Record<string, EightCases>> = {
  fence: [
    [2, 9, 22],
    [9, 2, 22],
    [1, 20, 42],
    [17, 1, 36],
    [5, 5, 20],
    [6, 10, 32],
    [35, 42, 154],
    [100, 75, 350],
  ],
  score: [
    [0, 0, 0],
    [100, 100, 100],
    [100, 0, 75],
    [0, 100, 25],
    [4, 1, 3.25],
    [7, 9, 7.5],
    [98, 99, 98.25],
    [50, 25, 43.75],
  ],
  clip: [
    [-5, 5, -5],
    [5, 5, 5],
    [0, 0, 0],
    [-2, 0, 0],
    [4, 0, 0],
    [-1, 6, -1],
    [-56, 1, -1],
    [100, 4, 4],
  ],
  admit: [
    [0, 0, 1],
    [1, 0, 1],
    [-5, -5, 1],
    [-5, -4, 0],
    [-5, -6, 1],
    [-100, 20, 0],
    [15, -2, 1],
    [22, 23, 0],
  ],
  bearing: [
    [0, 359, 1],
    [359, 0, 1],
    [1, 1, 0],
    [90, 270, 180],
    [224, 44, 180],
    [20, 201, 179],
    [201, 20, 179],
    [2, 179, 177],
  ],
  crate: [
    [1, 1, 1],
    [2, 3, 12],
    [4, 2, 32],
    [7, 7, 343],
    [2, 1, 4],
    [100, 8, 80000],
    [12, 5, 720],
    [9, 14, 1134],
  ],
  routes: [
    [0, 0, 0],
    [0, 7, 0],
    [1, 1, 0],
    [2, 1, 2],
    [2, 0, 0],
    [2, 4, 8],
    [10, 5, 450],
    [50, 2, 4900],
  ],
  days: [
    [0, 0, 0],
    [0, 5, 5],
    [0, 6, 5],
    [1, 0, 5],
    [4, 1, 21],
    [4, 5, 25],
    [9, 6, 50],
    [52, 3, 263],
  ],
  overlap: [
    [0, 0, 10],
    [0, 9, 1],
    [11, 1, 0],
    [11, 0, 0],
    [1, 10, 1],
    [9, 0, 1],
    [100, 95, 5],
    [900, 942, 0],
  ],
  promo: [
    [0, 5, 0],
    [1, 4, 4],
    [2, 0, 0],
    [4, 6, 18],
    [6, 15, 60],
    [7, 1, 5],
    [8, 9, 54],
    [100, 4, 268],
  ],
  draws: [
    [0, 1, 0],
    [1, 0, 1],
    [2, 2, 0.25],
    [1, 3, 0.0625],
    [7, 1, 0.765625],
    [1, 7, 0.015625],
    [5, 11, 0.09765625],
    [17, 15, 0.2822265625],
  ],
  matrix: [
    [0, 0, -10],
    [1, 1, -9],
    [-3, -4, 2],
    [4, -3, -22],
    [5, 2, 0],
    [0, -9, -10],
    [20, 30, 590],
    [-15, 0, -10],
  ],
};

export function gradeTransfer(task: Exercise, answer: string): boolean {
  const canonical = transfer.find((candidate) => candidate.id === task.id);
  if (!canonical || !isDeepStrictEqual(canonical, task) || !Object.hasOwn(held, task.id))
    throw Error('Unknown or altered transfer task');
  return inspect(canonical, answer, [...canonical.examples, ...held[canonical.id]]) === '';
}
