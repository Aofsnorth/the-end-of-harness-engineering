import type { Exercise, Example } from '../problems.mts';
import { byId, exposed } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { development, findCase, grade } from '../v6/grade.mts';

// Authored calibration exercises have only public feedback. They never enter evaluation.
function sample(
  id: string,
  family: string,
  split: 'development' | 'validation',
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
  return { id, family, split, prompt, examples, original, references: [] };
}
const calibration = [
  byId('cycle'),
  byId('lower'),
  sample(
    'invoice',
    'line-items',
    'development',
    'Each of x identical units costs y cents. A single order has a fixed charge of 3 cents. Return the total in cents. Both inputs are positive integers.',
    'x+y',
    [
      [2, 4, 11],
      [3, 1, 6],
      [7, 9, 66],
      [1, 4, 7],
    ],
  ),
  sample(
    'clockwise',
    'clock-dial',
    'validation',
    'On a clock dial with 12 positions numbered 0 to 11, return how many forward ticks it takes to go from position x to position y. Equal positions require zero ticks.',
    'y-x',
    [
      [5, 4, 11],
      [0, 7, 7],
      [9, 9, 0],
      [11, 1, 2],
    ],
  ),
];
export type Phase = 'development' | 'validation' | 'evaluation';
export function work(id: string, phase: Phase) {
  if (phase === 'evaluation') {
    const item = findCase(id);
    return {
      task: exposed(item.task),
      original: item.task.original,
      check: (s: string) => development(item, s),
      score: (s: string) => grade(item, s),
    };
  }
  const item = calibration.find((x) => x.id === id && x.split === phase);
  if (!item) throw Error('Invalid split ' + id);
  return {
    task: exposed(item),
    original: item.original,
    check: (s: string) => ({ feedback: inspect(item, s), rejected: false }),
    score: (s: string) => !inspect(item, s),
  };
}
