import type { Problem } from './contracts.mts';

export type Example = readonly [number, number, number];
export type Exercise = Problem & {
  readonly split: 'train' | 'validation' | 'development' | 'test';
  readonly original: string;
  readonly examples: readonly Example[];
};

const references = [
  'JavaScript division returns a floating-point number. The sign of the remainder follows the dividend.',
  'ceil rounds toward positive infinity, floor toward negative infinity, abs returns magnitude.',
  'min and max choose the least and greatest arguments. Function arguments are separated by commas.',
];

function exercise(
  id: string,
  family: string,
  split: Exercise['split'],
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
  return { id, family, split, original, examples, references, prompt };
}

export const exercises = [
  exercise(
    'distance',
    'geometry',
    'train',
    'Compute the nonnegative distance between two integers on the number line.',
    'x-y',
    [
      [2, 5, 3],
      [9, 1, 8],
    ],
  ),
  exercise(
    'lower',
    'ordering',
    'validation',
    'Return the smaller of two signed integers.',
    'Math.max(x,y)',
    [
      [3, 4, 3],
      [-4, 3, -4],
    ],
  ),
  exercise(
    'stock',
    'inventory',
    'development',
    'Remove y items from a stock of x items. Remaining stock cannot be negative. Both inputs are nonnegative integers.',
    'x-y',
    [
      [1, 3, 0],
      [5, 2, 3],
    ],
  ),
  exercise(
    'sheets',
    'packing',
    'development',
    'Minimum number of sheets to hold x labels if each sheet holds y labels. x is a nonnegative integer and y a positive integer.',
    'Math.floor(x/y)',
    [
      [9, 4, 3],
      [4, 4, 1],
    ],
  ),
  exercise(
    'cycle',
    'indexing',
    'development',
    'Wrap signed integer index x into [0, y-1] with period y, where y is a positive integer.',
    'x%y',
    [
      [-1, 5, 4],
      [6, 5, 1],
    ],
  ),
  exercise(
    'midpoint',
    'interval',
    'test',
    'Return the midpoint of two integers rounded down even if negative.',
    'Math.ceil((x+y)/2)',
    [
      [1, 4, 2],
      [-2, 1, -1],
    ],
  ),
] as const;

export function byId(id: string) {
  const task = exercises.find((x) => x.id === id);
  if (!task) throw Error('Unknown task');
  return task;
}

export function exposed(task: Exercise): Problem {
  const { id, family, prompt, references } = task;
  return Object.freeze({ id, family, prompt, references: Object.freeze([...references]) });
}
