// Supplemental counterexample search only. No imports from the live worker or the grader.
import type { Example } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { fresh } from './problems.mts';
import type { FreshRow } from './trial.mts';

// Use exact binary fractions throughout. Small independent enumerations avoid
// simply repeating the algebra used by the regression tests.
function derivative(x: number, y: number) {
  const p = (t: number) => x * t ** 3 + y * t ** 2;
  // Five-point centered stencil is exact for a cubic.
  return (p(0) - 8 * p(1) + 8 * p(3) - p(4)) / 12;
}
function makespan(x: number, y: number) {
  const jobs = [x, y, 6];
  return Math.min(
    ...Array.from({ length: 8 }, (_, mask) => {
      const loads = [0, 0];
      for (const [j, size] of jobs.entries()) loads[(mask >> j) & 1] += size;
      return Math.max(...loads);
    }),
  );
}
function nearest(x: number, y: number) {
  let value = 0;
  for (let n = y; n <= x + y; n += y) {
    if (Math.abs(n - x) < Math.abs(value - x)) value = n;
  }
  return value;
}

export const challengeSize = 64;
function example(id: string, i: number): Example {
  const a = 130 + i;
  const b = 1 + ((i * 17) % 53);
  const signed = i % 2 ? -a : a;
  const other = i % 4 < 2 ? b : -b;
  switch (id) {
    case 'seat': {
      const y = 1 + (i % 12);
      return [a, y, 12 * (a - 1) + y];
    }
    case 'pad': {
      const y = i % 4 ? b : a;
      return [a, y, (y - (a % y)) % y];
    }
    case 'pipe':
      return [a, b, a - 1 + b];
    case 'frames': {
      const y = i % 2 ? b : a + (i % 15) - 7;
      let windows = 0;
      for (let start = 0; start + y <= a; start += 3) windows++;
      return [a, y, windows];
    }
    case 'circuit': {
      const sum = i % 2 ? 256 : 512;
      return [a, sum - a, (a * (sum - a)) / sum];
    }
    case 'slope':
      return [signed, other, other / 8 - signed / 8];
    case 'multiples': {
      const y = signed + (i % 3 ? b : 0);
      let count = 0;
      for (let n = signed; n <= y; n++) if (n % 5 === 0) count++;
      return [signed, y, count];
    }
    case 'snap': {
      const y = i % 4 ? b : 2 * a;
      return [a, y, nearest(a, y)];
    }
    case 'loss':
      return [signed, other, signed ** 2 / 2 + other ** 2 / 2];
    case 'derivative':
      return [signed, other, derivative(signed, other)];
    case 'quote': {
      const text = 'a'.repeat(a) + '"'.repeat(b);
      return [a, b, ('"' + text.replaceAll('"', '""') + '"').length];
    }
    case 'jobs': {
      const y = i % 3 ? a + (i % 19) - 9 : b;
      return [a, y, makespan(a, y)];
    }
    default:
      throw Error('Unknown diagnostic domain');
  }
}

export function challengeCases(id: string) {
  return Array.from({ length: challengeSize }, (_, i) => example(id, i));
}

export function challenge(rows: FreshRow[]) {
  const failures = [];
  let checked = 0;
  for (const { task, arm, result } of rows) {
    if (!result.pass) continue;
    const exercise = fresh.find((t) => t.id === task);
    if (!exercise) throw Error('Unknown diagnostic task');
    checked++;
    const witness = inspect(exercise, result.answer, challengeCases(task));
    if (witness) failures.push({ task, arm, witness });
  }
  return { checked, casesPerAnswer: challengeSize, failures };
}
