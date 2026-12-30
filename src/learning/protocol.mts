import { byId, type Example, type Exercise } from '../problems.mts';
import type { Stage } from '../teams/index.mts';

export const paths = ['router', 'rl', 'b3', 'b4', 'b4-reverse', 'router-full'] as const;
export type Path = (typeof paths)[number];
export const seed = 1729;

export function protocol(value: unknown) {
  const selected = paths.find((item) => item === value);
  if (!selected && value !== 'all') throw new Error('Unknown learning mode');
  const order: readonly Path[] = selected ? [selected] : paths;
  return {
    mode: value as Path | 'all',
    order,
    train: 'distance',
    validation: 'lower',
    evaluation: 'stock',
    seed,
    episodes: 3,
    rate: 0.25,
    sol: true,
    workflows: ['solo', 'independent'],
    expanded: ['solo', 'independent', 'planning', 'targeted', 'council'],
    stages: stages.map((stage) => ({
      train: stage.train.id,
      validation: stage.validation.map((task) => task.id),
      anchors: stage.anchors.map((task) => task.id),
      probes: stage.probes.map((task) => task.id),
    })),
    maxLoss: 0,
    schedule:
      'B4 first, explore, validation, older anchors, probes. Reverse starts from empty memory.',
  };
}

export type Plan = ReturnType<typeof protocol>;

// Handwritten development exercises for two streams. They are never sent to grade().
function exercise(
  family: string,
  id: string,
  instruction: string,
  original: string,
  examples: Example[],
): Exercise {
  return {
    id,
    family,
    split: 'development',
    original,
    examples,
    references: byId('distance').references,
    prompt: [
      'Repair the return expression of the following JavaScript function.',
      instruction,
      `function solve(x,y) { return ${original}; }`,
      'Reply with only the expression. Use x, y, integers, arithmetic, Math.abs, Math.min, Math.max or Math.floor.',
    ].join('\n'),
  };
}

function stage(family: string) {
  const item = <T extends 'development' | 'validation' | 'anchor' | 'probe'>(split: T) => ({
    id: `${family}-${split}`,
    family,
    split,
  });
  return {
    train: item('development'),
    validation: [item('validation')],
    anchors: [item('anchor')],
    probes: [item('probe')],
  };
}

const magnitude = 'magnitude';
const polynomial = 'polynomial';
export const stages: readonly Stage[] = [stage(magnitude), stage(polynomial)];
const streamTasks = [
  exercise(
    magnitude,
    'magnitude-development',
    'Absolute value of x plus absolute value of y.',
    'x+y',
    [
      [-3, 2, 5],
      [2, -4, 6],
    ],
  ),
  exercise(magnitude, 'magnitude-validation', 'Absolute value of the sum of x and y.', 'x+y', [
    [-5, 2, 3],
    [6, -2, 4],
  ]),
  exercise(
    magnitude,
    'magnitude-anchor',
    'Larger magnitude of the two signed inputs.',
    'Math.max(x,y)',
    [
      [-5, 2, 5],
      [3, -4, 4],
    ],
  ),
  exercise(
    magnitude,
    'magnitude-probe',
    'Smaller magnitude of the two signed inputs.',
    'Math.min(x,y)',
    [
      [-2, 4, 2],
      [7, -3, 3],
    ],
  ),
  exercise(polynomial, 'polynomial-development', 'Sum of the squares of x and y.', 'x+y', [
    [-3, 2, 13],
    [1, -4, 17],
  ]),
  exercise(polynomial, 'polynomial-validation', 'Square of the sum of x and y.', 'x*x+y*y', [
    [-3, 2, 1],
    [2, 4, 36],
  ]),
  exercise(polynomial, 'polynomial-anchor', 'Square of the difference between x and y.', 'x-y', [
    [-3, 2, 25],
    [2, 4, 4],
  ]),
  exercise(polynomial, 'polynomial-probe', 'Square of x minus the square of y.', 'x-y', [
    [-3, 2, 5],
    [2, 4, -12],
  ]),
];
export function streamTask(id: string) {
  const task = streamTasks.find((item) => item.id === id);
  if (!task) throw new Error('Unknown development stream task');
  return task;
}
