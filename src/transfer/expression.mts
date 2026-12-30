import { source } from '../sandbox.mts';

function allowed(text: string) {
  try {
    source(text);
    return true;
  } catch {
    return false;
  }
}

// One deterministic boundary. Never mine prose or pick between fragments using test results.
export function firstExpression(raw: string): string | null {
  if (allowed(raw)) return raw.trim();
  const draft = raw
    .trim()
    .replace(/^```(?:js|javascript)?[ \t]*\r?\n/i, '')
    .replace(/^`/, '');
  const line = draft
    .split(/[\r\n;`]|\/\/|\/\*|<\/[a-z][\w-]*>|\?\s+[a-z]/i, 1)[0]
    .replace(/^return\s+/, '')
    .trim();
  return allowed(line) ? line : null;
}

const families = [
  ['Math.ceil', 'Math.floor', 'Math.abs'],
  ['Math.min', 'Math.max'],
  ['+', '-', '*', '/', '%'],
  ['x', 'y'],
];

// Single edits of a draft supplied by the worker. No task names, reference formulas or test values.
function* mutate(expression: string) {
  const words = expression.match(/Math\.\w+|\d+|[^\s]/g) ?? [];
  for (const [index, word] of words.entries()) {
    const left = words.slice(0, index).join(' ');
    const right = words.slice(index + 1).join(' ');
    const replacements = families.find((group) => group.includes(word)) ?? [];
    if (replacements === families[0]) yield left + ' ' + right;
    for (const alt of replacements) {
      if (alt !== word) yield [left, alt, right].join(' ');
    }
    if (/^\d+$/.test(word) && Number.isSafeInteger(Number(word))) {
      for (const change of [-1, 1]) yield [left, Number(word) + change, right].join(' ');
    }
  }
  for (const fn of families[0]) yield fn + '(' + expression + ')';
  for (const sign of ['+', '-']) yield '(' + expression + ')' + sign + '1';
  for (const [index, word] of words.entries()) {
    if (!['x', 'y'].includes(word)) continue;
    for (const replacement of [
      'Math.abs(' + word + ')',
      '(' + word + '+1)',
      '(' + word + '-1)',
      '(-' + word + ')',
    ]) {
      const edited = [...words];
      edited[index] = replacement;
      yield edited.join(' ');
    }
  }
}

/** Interleave different model drafts to avoid letting the longest one exhaust the budget. */
export function* alternatives(seeds: readonly string[]) {
  const key = (s: string) => s.replace(/\s/g, '');
  const distinct = new Map<string, string>();
  for (const s of seeds) if (!distinct.has(key(s))) distinct.set(key(s), s);
  const seen = new Set(distinct.keys());
  let generators = [...distinct.values()].map(mutate);
  while (generators.length) {
    const active: typeof generators = [];
    for (const gen of generators) {
      const step = gen.next();
      if (step.done) continue;
      active.push(gen);
      const candidate = step.value.trim();
      if (!seen.has(key(candidate)) && allowed(candidate)) {
        seen.add(key(candidate));
        yield candidate;
      }
    }
    generators = active;
  }
}
