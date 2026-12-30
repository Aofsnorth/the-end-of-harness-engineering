import type { Example, Exercise } from '../problems.mts';
import { inspect } from '../sandbox.mts';

// Adapted from the defective max_sublist_sum.py. Copyright 2017–2019 James Koppel.
// See data/quix/LICENSE. Only the suffix update is editable, not the loop or the maximum.
const original = 'x+y';
export const sublist: Exercise = {
  id: 'quix-sublist-update',
  family: 'contiguous-subarray',
  split: 'development',
  original,
  prompt: [
    'Repair the update of x in this JavaScript port. Input is an array of integers.',
    'Return the largest sum of a contiguous subarray. Empty subarrays are allowed.',
    'After each step x must be the largest sum of a suffix of the processed prefix, including the empty suffix.',
    `function maxSublistSum(array) { let x=0,best=0; for (const y of array) { x=${original}; best=Math.max(best,x); } return best; }`,
    'Reply with ONLY the replacement expression for x+y. No assignment, markup, or explanation.',
    'Use only x, y, integers, parentheses, + - * / %, and Math.min, Math.max, Math.ceil, Math.abs, Math.floor.',
  ].join('\n'),
  examples: [
    [0, -6, 0],
    [0, 4, 4],
    [4, 1, 5],
    [5, -2, 3],
  ],
  references: [
    'A suffix is a contiguous segment ending at the last processed item. The empty sum is zero.',
    'Math.max and Math.min select the greatest and least arguments, respectively.',
  ],
};

// Enumerate every suffix independently of the expression under test. Matching every
// transition from the initial zero implies matching the entire state sequence by induction.
function transitions(values: readonly number[]): Example[] {
  const cases: Example[] = [];
  let previous = 0;
  for (let end = 0; end < values.length; end++) {
    let best = 0;
    let sum = 0;
    for (let start = end; start >= 0; start--) {
      sum += values[start];
      best = Math.max(best, sum);
    }
    cases.push([previous, values[end], best]);
    previous = best;
  }
  return cases;
}

const hidden = [
  [-9, -1, -3],
  [2, -7, 17, -4, 12],
  [0, 0, 8, -8, 3],
  [7, 20, 30, -11, -53, 2],
  [101, -1, -1, 0, 5],
].flatMap(transitions);

export function privatePass(answer: string) {
  return inspect(sublist, answer, hidden) === '';
}
