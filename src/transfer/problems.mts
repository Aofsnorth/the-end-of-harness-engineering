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

export const transfer: readonly Exercise[] = Object.freeze([
  problem(
    'fence',
    'perimeter',
    'Find the perimeter of a rectangle whose side lengths are x and y. Both inputs are positive integers.',
    'x+y',
    [
      [3, 5, 16],
      [8, 2, 20],
      [1, 1, 4],
    ],
  ),
  problem(
    'score',
    'weighting',
    'Return the weighted mean of exam score x with weight 3 and project score y with weight 1. Both inputs are integers from 0 to 100. Keep fractional results.',
    '(x+y)/2',
    [
      [90, 70, 85],
      [1, 4, 1.75],
      [20, 20, 20],
    ],
  ),
  problem(
    'clip',
    'saturation',
    'Limit signed integer signal x to the closed range from negative y to positive y. Return the closest allowed value. The integer limit y is nonnegative.',
    'Math.min(x,y)',
    [
      [-8, 5, -5],
      [3, 7, 3],
      [9, 3, 3],
    ],
  ),
  problem(
    'admit',
    'threshold',
    'Return 1 when integer score x is at least the required integer score y. Return 0 otherwise. Both scores may be negative.',
    'Math.max(0,x-y)',
    [
      [8, 8, 1],
      [0, 3, 0],
      [7, 4, 1],
    ],
  ),
  problem(
    'bearing',
    'angles',
    'Two compass bearings x and y are whole degrees between 0 and 359 inclusive. Return the smaller angular separation in degrees, allowing rotation in either direction.',
    'Math.abs(x-y)',
    [
      [350, 10, 20],
      [50, 80, 30],
      [180, 0, 180],
    ],
  ),
  problem(
    'crate',
    'volume',
    'Compute the volume of a rectangular box with a square base of side length x and height y. Both inputs are positive integers.',
    'x*y',
    [
      [3, 2, 18],
      [1, 4, 4],
      [5, 1, 25],
    ],
  ),
  problem(
    'routes',
    'network',
    'A network has x nodes. Each ordered pair of different nodes has exactly y one-way routes. Return the total number of routes. Both inputs are nonnegative integers.',
    'x*x*y',
    [
      [3, 1, 6],
      [1, 2, 0],
      [4, 3, 36],
    ],
  ),
  problem(
    'days',
    'calendar',
    'A period starts on a Monday and lasts x full weeks plus y more days. Count the Monday through Friday days in the period. x is a nonnegative integer and y is from 0 through 6.',
    '5*x+y',
    [
      [1, 6, 10],
      [3, 0, 15],
      [2, 4, 14],
    ],
  ),
  problem(
    'overlap',
    'intersection',
    'Two sessions each last exactly ten minutes. They start at minutes x and y on the same timeline. Return the number of minutes during which both are active. Both inputs are nonnegative integers.',
    '10-Math.abs(x-y)',
    [
      [5, 25, 0],
      [8, 12, 6],
      [7, 7, 10],
    ],
  ),
  problem(
    'promo',
    'promotion',
    'For each complete group of three items one item is free. Given x total items including free ones and a unit price of y cents, compute the total price in cents. Both inputs are nonnegative integers.',
    'x*y',
    [
      [3, 8, 16],
      [5, 2, 8],
      [2, 7, 14],
    ],
  ),
  problem(
    'draws',
    'probability',
    'A bag contains x red balls and y blue balls. Draw a uniformly random ball twice with replacement. Return the probability that both draws are red. Counts are nonnegative integers and their sum is a positive power of two.',
    'x/(x+y)',
    [
      [1, 1, 0.25],
      [3, 1, 0.5625],
      [0, 4, 0],
    ],
  ),
  problem(
    'matrix',
    'determinant',
    'Return the determinant of the two by two matrix with first row [x, 5] and second row [2, y]. Both inputs are signed integers.',
    'x*y+10',
    [
      [2, 5, 0],
      [-3, 4, -22],
      [0, 1, -10],
    ],
  ),
]);
