import { exercises, type Example, type Exercise } from '../problems.mts';

export type Case = {
  task: Exercise;
  guard: readonly Example[];
  held: readonly Example[];
  source: string;
};

function sealed(rows: Example[]) {
  return Object.freeze(rows.map((row) => Object.freeze(row)));
}

// Project a numerical step into the same restricted, unprivileged expression VM for all arms.
export function repair(
  id: string,
  family: string,
  description: string,
  original: string,
  examples: Example[],
  guard: Example[],
  held: Example[],
  source: string,
): Case {
  const inputs = [...examples, ...guard, ...held];
  if (
    !/^(js|py)-[a-z0-9-]+$/.test(id) ||
    !family ||
    examples.length !== 3 ||
    guard.length !== 3 ||
    held.length < 8 ||
    inputs.some((row) => row.length !== 3 || !row.every(Number.isFinite)) ||
    new Set(inputs.map(([x, y]) => JSON.stringify([x, y]))).size !== inputs.length
  )
    throw Error('Invalid V6 case ' + id);
  const prompt = [
    'Fix the return expression in this JavaScript function.',
    description,
    'function solve(x,y) { return ' + original + '; }',
    'Reply ONLY with the replacement expression, no return keyword or markup.',
    'Use only x, y, integers, parentheses, + - * / %, and Math.min, Math.max, Math.ceil, Math.abs, Math.floor.',
  ].join('\n');
  const task: Exercise = Object.freeze({
    id,
    family,
    prompt,
    original,
    references: Object.freeze([...exercises[0].references]),
    split: 'test',
    examples: sealed(examples),
  });
  return Object.freeze({ task, guard: sealed(guard), held: sealed(held), source });
}
