import { exercises, type Example, type Exercise } from '../problems.mts';

// Preserve the pilot prompt format without changing its versioned source.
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

export const confirmation: readonly Exercise[] = Object.freeze([
  problem(
    'duration',
    'units',
    'Convert x hours and y extra minutes to total minutes. x is a nonnegative integer and y is an integer from 0 through 59.',
    'x+y',
    [
      [2, 15, 135],
      [0, 30, 30],
      [1, 0, 60],
    ],
  ),
  problem(
    'rook',
    'movement',
    'On an empty board of x rows and y columns, count the distinct other squares a rook can reach in one move along its row or column. Both inputs are positive integers.',
    'x+y',
    [
      [3, 5, 6],
      [1, 1, 0],
      [4, 4, 6],
    ],
  ),
  problem(
    'parity',
    'parity',
    'Return 1 if exactly one of the two nonnegative integers x and y is odd, or 0 otherwise.',
    '(x*y)%2',
    [
      [1, 2, 1],
      [3, 5, 0],
      [4, 4, 0],
    ],
  ),
  problem(
    'digit',
    'numerals',
    'Return the second digit from the right in the base-y representation of nonnegative integer x. Missing digits are zero. The integer base y is between 2 and 16 inclusive.',
    'x%y',
    [
      [427, 10, 2],
      [1, 2, 0],
      [12, 3, 1],
    ],
  ),
  problem(
    'partners',
    'combinations',
    'From x distinct people, y wear hats. Count the unordered pairs containing exactly one person with a hat. Integers satisfy 0 <= y <= x.',
    'x*y',
    [
      [5, 2, 6],
      [3, 3, 0],
      [4, 1, 3],
    ],
  ),
  problem(
    'triangle',
    'area',
    'Return the exact area of a triangle with base x and perpendicular height y. Both inputs are positive integers. Retain fractional halves.',
    'Math.floor(x*y/2)',
    [
      [3, 3, 4.5],
      [4, 5, 10],
      [7, 1, 3.5],
    ],
  ),
  problem(
    'wages',
    'payroll',
    'Compute pay for x whole hours at an hourly rate of y. Only hours beyond the first 40 are paid at double rate. Both inputs are nonnegative integers.',
    'x*y',
    [
      [41, 10, 420],
      [12, 3, 36],
      [60, 2, 160],
    ],
  ),
  problem(
    'median',
    'rank',
    'Return the median of the three integers x, y and zero. Count repeated values separately. Inputs may be negative.',
    'Math.max(x,y)',
    [
      [3, 5, 3],
      [-2, 6, 0],
      [-9, -3, -3],
    ],
  ),
  problem(
    'tip',
    'percentages',
    'Compute a tip of y percent of a bill of x cents. Return whole cents rounded to the nearest integer, with ties rounded up. x is a nonnegative integer and y is an integer from 0 through 100.',
    'Math.floor(x*y/100)',
    [
      [15, 10, 2],
      [103, 8, 8],
      [50, 25, 13],
    ],
  ),
  problem(
    'series',
    'progression',
    'Sum y consecutive integers starting with x. The signed integer x is the first term. The nonnegative integer y is the number of terms. An empty sum is zero.',
    'x*y',
    [
      [3, 4, 18],
      [-2, 5, 0],
      [7, 1, 7],
    ],
  ),
  problem(
    'quotient',
    'truncation',
    'Divide signed integer x by positive integer y and truncate the quotient toward zero.',
    'Math.floor(x/y)',
    [
      [-5, 2, -2],
      [5, 2, 2],
      [-6, 3, -2],
    ],
  ),
  problem(
    'mirror',
    'reflection',
    'Reflect the coordinate x across the point y on the number line and return the new coordinate. Both inputs are signed integers.',
    'y-x',
    [
      [2, 5, 8],
      [5, 2, -1],
      [-3, 0, 3],
    ],
  ),
]);
