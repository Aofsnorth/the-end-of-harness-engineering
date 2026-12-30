import { alternatives, firstExpression } from '../transfer/expression.mts';

// A small policy language. It can reorder enumerators, never execute user code.
export const operators = ['mutation', 'wrap', 'swap', 'compose'] as const;
type Op = (typeof operators)[number];
export function compile(program: string): readonly Op[] {
  const order = program.split(' ');
  if (order.length !== operators.length || !operators.every((op) => order.includes(op)))
    throw Error('Invalid edit program');
  return Object.freeze(order as Op[]);
}

function* edits(op: Op, raw: string) {
  const value = '(' + raw + ')';
  if (op === 'mutation') {
    yield* alternatives([raw]);
  } else if (op === 'wrap') {
    for (const fn of ['abs', 'floor', 'ceil']) yield 'Math.' + fn + value;
    for (const fn of ['max', 'min']) yield 'Math.' + fn + '(0,' + raw + ')';
    for (const sign of ['+', '-']) yield value + sign + '1';
  } else if (op === 'swap') {
    yield raw.replace(/\b[xy]\b/g, (token) => (token === 'x' ? 'y' : 'x'));
    yield '-' + value;
    for (const [left, right] of [
      ['min', 'max'],
      ['max', 'min'],
      ['ceil', 'floor'],
      ['floor', 'ceil'],
    ]) {
      if (raw.includes(left)) yield raw.replace(left, right);
    }
  } else {
    for (const v of ['x', 'y']) {
      for (const sign of ['+', '-', '*', '/']) yield value + sign + v;
      for (const fn of ['max', 'min']) yield 'Math.' + fn + '(' + v + ',' + raw + ')';
    }
  }
}

// Round robin makes the first few tests sensitive to the ordering program.
// Never normalize whitespace for evaluation: removing it can change the token stream.
export function* patches(seed: string, order: readonly Op[]) {
  const seen = new Set([seed]);
  const active = order.map((op) => edits(op, seed));
  while (active.length) {
    const gen = active.shift();
    if (!gen) return;
    const next = gen.next();
    if (next.done) continue;
    active.push(gen);
    const expr = next.value.trim();
    if (!seen.has(expr) && firstExpression(expr) === expr) {
      seen.add(expr);
      yield expr;
    }
  }
}
