import { getQuickJS } from 'quickjs-emscripten';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Example, Exercise } from './problems.mts';

const wasm = await getQuickJS();
const allowed = /^(?:Math\.(?:abs|ceil|floor|min|max)\b|[xy]|\d|[ \t(),+*/%-])+$/;
export function source(answer: string) {
  const body = answer.trim();
  if (!body || body.length > 192 || !allowed.test(body) || /\/\*|\/\/|\*\*|--|\+\+/.test(body))
    throw Error('Expected one allowed arithmetic expression.');
  return "function solve(x,y){'use strict';return (" + body + ');}\n';
}

// One short-lived Wasm realm per case. No host functions, dynamic modules or project files.
function runCase(code: string, x: number, y: number) {
  const vm = wasm.newContext();
  try {
    vm.runtime.setMemoryLimit(2 * 1024 * 1024);
    vm.runtime.setMaxStackSize(128 * 1024);
    const until = performance.now() + 100;
    vm.runtime.setInterruptHandler(() => performance.now() > until);
    const out = vm.evalCode(code + 'solve(' + x + ',' + y + ')', 'solution.js');
    if (out.error) {
      out.error.dispose();
      return null;
    }
    try {
      if (vm.typeof(out.value) !== 'number') return null;
      const value = vm.getNumber(out.value);
      return Number.isFinite(value) ? value : null;
    } finally {
      out.value.dispose();
    }
  } finally {
    vm.dispose();
  }
}

export function inspect(
  task: Exercise,
  answer: string,
  cases: readonly Example[] = task.examples,
): string {
  let replacement: string;
  try {
    replacement = source(answer);
  } catch {
    return 'Expected one allowed arithmetic expression.';
  }
  const root = mkdtempSync(join(tmpdir(), 'teohe-patch-'));
  try {
    const file = join(root, 'solution.js');
    writeFileSync(file, source(task.original), { flag: 'wx' });
    writeFileSync(file, replacement);
    const code = readFileSync(file, 'utf8');
    for (const [x, y, want] of cases) {
      const result = runCase(code, x, y);
      if (result !== want)
        return (
          'solve(' +
          x +
          ',' +
          y +
          ') returned ' +
          (result ?? 'an invalid number') +
          ' instead of ' +
          want +
          '.'
        );
    }
    return '';
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
