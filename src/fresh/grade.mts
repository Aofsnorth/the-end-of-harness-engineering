import { isDeepStrictEqual } from 'node:util';
import type { Example, Exercise } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { fresh } from './problems.mts';

type EightCases = readonly [Example, Example, Example, Example, Example, Example, Example, Example];
const held: Readonly<Record<string, EightCases>> = {
  seat: [
    [1, 11, 11],
    [1, 8, 8],
    [2, 1, 13],
    [3, 12, 36],
    [7, 7, 79],
    [15, 2, 170],
    [40, 6, 474],
    [100, 12, 1200],
  ],
  pad: [
    [0, 19, 0],
    [32, 1, 0],
    [1, 16, 15],
    [22, 7, 6],
    [120, 10, 0],
    [127, 64, 1],
    [1000, 512, 24],
    [45, 11, 10],
  ],
  pipe: [
    [1, 32, 32],
    [2, 5, 6],
    [6, 2, 7],
    [9, 9, 17],
    [25, 8, 32],
    [2, 2, 3],
    [100, 14, 113],
    [6, 32, 37],
  ],
  frames: [
    [0, 20, 0],
    [14, 14, 1],
    [8, 3, 2],
    [15, 1, 5],
    [1, 44, 0],
    [100, 9, 31],
    [19, 7, 5],
    [48, 24, 9],
  ],
  circuit: [
    [2, 2, 1],
    [2, 6, 1.5],
    [11, 5, 3.4375],
    [9, 23, 6.46875],
    [37, 27, 15.609375],
    [1, 127, 0.9921875],
    [128, 128, 64],
    [221, 35, 30.21484375],
  ],
  slope: [
    [-5, -33, -3.5],
    [48, 93, 5.625],
    [0, 16, 2],
    [88, 0, -11],
    [1, -4, -0.625],
    [-1, 1, 0.25],
    [-88, -88, 0],
    [-100, 100, 25],
  ],
  multiples: [
    [-2, 2, 1],
    [-13, -4, 2],
    [-9, -6, 0],
    [15, 15, 1],
    [11, 11, 0],
    [-31, 16, 10],
    [0, 29, 6],
    [27, 40, 3],
  ],
  snap: [
    [0, 9, 0],
    [4, 8, 0],
    [11, 4, 12],
    [18, 3, 18],
    [8, 5, 10],
    [9, 5, 10],
    [32, 1, 32],
    [101, 16, 96],
  ],
  loss: [
    [0, 13, 84.5],
    [7, -8, 56.5],
    [-4, -6, 26],
    [11, 0, 60.5],
    [-1, -1, 1],
    [0, -5, 12.5],
    [100, -100, 10000],
    [23, 17, 409],
  ],
  derivative: [
    [0, 14, 56],
    [5, 3, 72],
    [-7, -8, -116],
    [11, -33, 0],
    [100, 1, 1204],
    [-1, 0, -12],
    [0, -5, -20],
    [15, 15, 240],
  ],
  quote: [
    [0, 0, 2],
    [1, 1, 5],
    [0, 1, 4],
    [2, 10, 24],
    [20, 1, 24],
    [10, 7, 26],
    [100, 20, 142],
    [75, 0, 77],
  ],
  jobs: [
    [2, 14, 14],
    [4, 5, 9],
    [12, 6, 12],
    [19, 19, 25],
    [1, 6, 7],
    [7, 9, 13],
    [5, 1, 6],
    [20, 13, 20],
  ],
};

// Fail on accidental overlap without exposing private cases to the worker.
for (const task of fresh) {
  const inputs = [...task.examples, ...held[task.id]].map(([x, y]) => x + ',' + y);
  if (new Set(inputs).size !== 11) throw Error('Duplicate or missing fresh cases');
}

export function gradeFresh(task: Exercise, answer: string): boolean {
  const canonical = fresh.find((candidate) => candidate.id === task.id);
  if (!canonical || !isDeepStrictEqual(canonical, task) || !Object.hasOwn(held, task.id))
    throw Error('Unknown or altered fresh task');
  return inspect(canonical, answer, [...canonical.examples, ...held[canonical.id]]) === '';
}
