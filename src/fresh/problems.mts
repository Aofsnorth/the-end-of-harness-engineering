import { exercises, type Example, type Exercise } from '../problems.mts';

// Match the existing prompt contract without changing previously frozen modules.
const references = Object.freeze([...exercises[0].references]);
function problem(
  id: string,
  family: string,
  description: string,
  original: string,
  examples: Example[],
): Exercise {
  const prompt = [
    'Fix the return expression in this JavaScript function.',
    description,
    'function solve(x,y) { return ' + original + '; }',
    'Reply ONLY with the replacement expression, no return keyword or markup.',
    'Use only x, y, integers, parentheses, + - * / %, and Math.min, Math.max, Math.ceil, Math.abs, Math.floor.',
  ].join('\n');
  return Object.freeze({
    id,
    family,
    prompt,
    original,
    references,
    split: 'test',
    examples: Object.freeze(examples.map((row) => Object.freeze(row))),
  });
}
export const fresh: readonly Exercise[] = Object.freeze([
  problem(
    'seat',
    'addressing',
    'Seats are numbered from 1 across each row of 12, then continue in the next row. Return the seat number in row x and column y. Rows start at 1 and columns run from 1 through 12. Both inputs are integers.',
    '12*x+y',
    [
      [2, 11, 23],
      [1, 12, 12],
      [10, 1, 109],
    ],
  ),
  problem(
    'pad',
    'alignment',
    'A file contains x bytes. Return the smallest number of zero bytes to append so its length is divisible by y. Append nothing if already aligned. Integers satisfy x >= 0 and y > 0.',
    'y-x%y',
    [
      [16, 8, 0],
      [17, 8, 7],
      [5, 3, 1],
    ],
  ),
  problem(
    'pipe',
    'pipelining',
    'An empty pipeline has x stages. Each second one new item may enter, and every item in the pipeline advances through one stage. Return the minimum seconds to finish y items. Both inputs are positive integers.',
    'x*y',
    [
      [4, 3, 6],
      [1, 17, 17],
      [12, 1, 12],
    ],
  ),
  problem(
    'frames',
    'windowing',
    'A recording has x samples numbered from 0. Windows of y consecutive samples start at positions 0, 3, 6 and so on. Count only complete windows. Integers satisfy x >= 0 and y > 0.',
    'Math.floor(x/y)',
    [
      [11, 5, 3],
      [4, 5, 0],
      [7, 2, 2],
    ],
  ),
  problem(
    'circuit',
    'resistance',
    'Two resistors of x and y ohms are connected in parallel. Return their equivalent resistance in ohms. Both values are positive integers and their sum is a power of two. Keep fractional values.',
    'x+y',
    [
      [4, 4, 2],
      [3, 5, 1.875],
      [1, 7, 0.875],
    ],
  ),
  problem(
    'slope',
    'gradient',
    'A straight road is at elevation x metres at the start and y metres after 8 horizontal metres. Return the signed rise per horizontal metre as an exact fraction in numeric form. Both inputs are signed integers.',
    '(x-y)/8',
    [
      [-4, 5, 1.125],
      [21, 5, -2],
      [14, 14, 0],
    ],
  ),
  problem(
    'multiples',
    'divisibility',
    'Count the multiples of 5 in the closed interval from x to y. Include zero if present. Both inputs are signed integers with x <= y.',
    'Math.floor((y-x)/5)',
    [
      [-5, 5, 3],
      [7, 14, 1],
      [11, 13, 0],
    ],
  ),
  problem(
    'snap',
    'quantization',
    'Return the multiple of y nearest to x. If there is a tie choose the smaller multiple. Integers satisfy x >= 0 and y > 0.',
    'Math.floor(x/y)*y',
    [
      [17, 6, 18],
      [15, 6, 12],
      [10, 7, 7],
    ],
  ),
  problem(
    'loss',
    'residuals',
    'Two predictions have signed integer errors x and y. Compute the mean squared error over the two predictions. Keep fractional halves.',
    '(x+y)*(x+y)/4',
    [
      [-3, 3, 9],
      [6, 7, 42.5],
      [4, 4, 16],
    ],
  ),
  problem(
    'derivative',
    'calculus',
    'For the polynomial p(t) = x times t cubed plus y times t squared, return its first derivative evaluated at t = 2. The coefficients x and y are signed integers.',
    '8*x+4*y',
    [
      [1, 0, 12],
      [-2, 3, -12],
      [0, 9, 36],
    ],
  ),
  problem(
    'quote',
    'escaping',
    'A string contains x ordinary one-byte characters and y double quotes. Encode each internal double quote as two double quotes and surround the result with one double quote on each end. Return the byte count. Both inputs are nonnegative integers.',
    'x+y+2',
    [
      [0, 3, 8],
      [9, 0, 11],
      [7, 5, 19],
    ],
  ),
  problem(
    'jobs',
    'scheduling',
    'Three jobs take x, y and 6 minutes respectively. Two identical workers can each run one job at a time. Jobs cannot be split or interrupted. Return the minimum minutes until all jobs finish. Both inputs are positive integers.',
    'Math.ceil((x+y+6)/2)',
    [
      [6, 6, 12],
      [1, 2, 6],
      [8, 4, 10],
    ],
  ),
]);
