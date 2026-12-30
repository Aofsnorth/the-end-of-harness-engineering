import { type Case, repair } from './cases.mts';

// Numeric state transitions from the four pinned Python programs. Only the
// requested expression is editable. Original programs are data and never run.
export const py: readonly Case[] = [
  repair(
    'py-search',
    'binary-search-progress',
    'Binary search uses a half-open interval ending at index y (excluded). After inspecting index x, the target is strictly larger than the value there. Return the new inclusive lower index, retaining every position that could still match. Both indices are integers and 0 <= x < y.',
    'x',
    [
      [0, 1, 1],
      [3, 6, 4],
      [8, 10, 9],
    ],
    [
      [1, 2, 2],
      [5, 9, 6],
      [31, 32, 32],
    ],
    [
      [1, 3, 2],
      [2, 4, 3],
      [3, 5, 4],
      [7, 8, 8],
      [7, 15, 8],
      [16, 28, 17],
      [29, 30, 30],
      [100, 167, 101],
    ],
    'data/v6/py/find_in_sorted.py',
  ),
  repair(
    'py-lis',
    'subsequence-record',
    'While processing distinct values, the longest strictly increasing subsequence so far has length x. The new value can extend a previous increasing subsequence of length at most y. Return the longest length over the entire processed prefix including this new value. Both lengths are integers with 0 <= y <= x.',
    'y+1',
    [
      [0, 0, 1],
      [4, 1, 4],
      [3, 3, 4],
    ],
    [
      [2, 0, 2],
      [7, 6, 7],
      [1, 1, 2],
    ],
    [
      [1, 0, 1],
      [5, 0, 5],
      [4, 2, 4],
      [9, 2, 9],
      [17, 17, 18],
      [6, 6, 7],
      [25, 24, 25],
      [101, 73, 101],
    ],
    'data/v6/py/lis.py',
  ),
  repair(
    'py-root',
    'newton-residual',
    'A Newton iteration estimates the square root of x using a current approximation y. Return the absolute residual of the defining equation, in the units of the radicand, to compare with a tolerance. The input x is at least 1 and y is positive. Both may be fractional.',
    'Math.abs(x-y)',
    [
      [2, 1, 1],
      [9, 3, 0],
      [16, 8, 48],
    ],
    [
      [4, 2.5, 2.25],
      [10, 3, 1],
      [25, 4, 9],
    ],
    [
      [8, 3, 1],
      [49, 7, 0],
      [64, 7, 15],
      [1, 0.5, 0.75],
      [20, 4.5, 0.25],
      [100, 10.5, 10.25],
      [2, 1.5, 0.25],
      [81, 10, 19],
    ],
    'data/v6/py/sqrt.py',
  ),
  repair(
    'py-pack',
    'knapsack-eligibility',
    'A knapsack table considers adding an item of weight x to a subproblem with capacity y. Return exactly 1 if the item fits and 0 otherwise. Both quantities are positive integers. Use only the allowed arithmetic operations.',
    'Math.min(1,Math.max(0,y-x))',
    [
      [2, 3, 1],
      [4, 4, 1],
      [8, 7, 0],
    ],
    [
      [1, 1, 1],
      [3, 12, 1],
      [12, 3, 0],
    ],
    [
      [1, 10, 1],
      [10, 1, 0],
      [100, 100, 1],
      [11, 12, 1],
      [3, 2, 0],
      [27, 29, 1],
      [30, 24, 0],
      [6, 6, 1],
    ],
    'data/v6/py/knapsack.py',
  ),
];
