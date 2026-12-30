import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Example } from '../src/problems.mts';
import { inspect } from '../src/sandbox.mts';
import { py } from '../src/v6/py.mts';

const digests: Record<string, string> = {
  'find_in_sorted.py': 'b640b4bcb1b2c0f7875de8f13df191f4e61ddf7e6fbdcfc42d477ec60885d3c7',
  'lis.py': 'fe9e751f62674299be95f5026c30c778ec331eb449caaa9a13f6b2908e44a016',
  'sqrt.py': 'e3623a160e6ada452b36ce0bd2370fc031943e2c1ae93aae5f0c82865e083ebf',
  'knapsack.py': 'ce8ab048641f73e89cf0f196237a0c13d1e78025f6c44f4e92e4fd834f10123b',
  LICENSE: '3bb03003929be645f6557a66fcb9820f527df7ce2b51b491405d233cb191d517',
};

// Test-only repairs. Outer flows below generate independent state transitions
// using trusted logic. All code strings are checked in QuickJS via inspect.
const repairs: Record<string, string> = {
  'py-search': 'x+1',
  'py-lis': 'Math.max(x,y+1)',
  'py-root': 'Math.abs(y*y-x)',
  'py-pack': 'Math.min(1,Math.max(0,1+y-x))',
};

test('QuixBugs inputs match the pinned buggy sources and MIT notice', () => {
  for (const [name, digest] of Object.entries(digests)) {
    const path = 'data/v6/py/' + name;
    assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), digest);
    if (name !== 'LICENSE') assert.equal(py.filter((item) => item.source === path).length, 1);
  }
});

test('all Python projections start red and reject patches tailored to the six public checks', () => {
  assert.equal(py.length, 4);
  for (const { task, guard, held } of py) {
    const publicCases = [...task.examples, ...guard];
    const answer = repairs[task.id];
    assert.notEqual(inspect(task, task.original), '', task.id);
    assert.equal(inspect(task, answer, [...publicCases, ...held]), '', task.id);
    const overfit = answer + '+' + publicCases.map(([x]) => '(x-(' + x + '))').join('*');
    assert.equal(inspect(task, overfit, publicCases), '', task.id);
    assert.notEqual(inspect(task, overfit, held), '', task.id);
  }
});

function checkTrace(id: string, cases: Example[]) {
  const task = py.find((item) => item.task.id === id)?.task;
  assert.ok(task);
  assert.notEqual(inspect(task, task.original, cases), '');
  assert.equal(inspect(task, repairs[id], cases), '');
}

test('half-open search narrows strictly, even for a missing last element', () => {
  const cases: Example[] = [];
  const values = [-4, 0, 3, 8, 10, 17, 20, 22, 29];
  for (const target of [-8, -4, 8, 9, 17, 22, 29, 30]) {
    let start = 0,
      end = values.length,
      found = -1;
    while (start < end) {
      const mid = start + Math.floor((end - start) / 2);
      if (target < values[mid]) end = mid;
      else if (target > values[mid]) {
        const next = mid + 1;
        cases.push([mid, end, next]);
        start = next;
      } else {
        found = mid;
        break;
      }
    }
    assert.equal(found, values.indexOf(target));
  }
  checkTrace('py-search', cases);
});

test('the LIS running record survives a late shorter subsequence', () => {
  const cases: Example[] = [];
  for (const seq of [
    [4, 1, 5, 3, 7, 6, 2],
    [11, 14, 15, 16, 0],
    [7, 5, 3, 1],
  ]) {
    const bestEnding: number[] = [];
    for (const [i, value] of seq.entries()) {
      const prior = Math.max(0, ...bestEnding);
      const prefix = Math.max(0, ...bestEnding.filter((_, j) => seq[j] < value));
      bestEnding.push(prefix + 1);
      assert.equal(i + 1, bestEnding.length);
      cases.push([prior, prefix, Math.max(...bestEnding)]);
    }
  }
  checkTrace('py-lis', cases);
});

test('Newton residual gives a stopping criterion on positive inputs', () => {
  const cases: Example[] = [];
  const tolerance = 0.001;
  for (const x of [1, 2, 3, 4, 9, 25, 81]) {
    let y = x / 2;
    for (let i = 0; i < 20; i++) {
      const residual = Math.abs(x - y * y);
      cases.push([x, y, residual]);
      if (residual <= tolerance) break;
      y = (y + x / y) / 2;
    }
    assert.ok(Math.abs(y - Math.sqrt(x)) <= tolerance);
  }
  checkTrace('py-root', cases);
});

test('knapsack honors exact fits and agrees with exhaustive subset search', () => {
  const cases: Example[] = [];
  const items = [
    [5, 6],
    [4, 7],
    [2, 5],
    [3, 4],
  ];
  const dp = Array<number>(10).fill(0);
  for (const [weight, value] of items) {
    for (let room = dp.length - 1; room >= 1; room--) {
      const fits = weight <= room;
      cases.push([weight, room, Number(fits)]);
      if (fits) dp[room] = Math.max(dp[room], value + dp[room - weight]);
    }
  }
  for (const [capacity, best] of dp.entries()) {
    let expected = 0;
    for (let mask = 0; mask < 2 ** items.length; mask++) {
      const subset = items.filter((_, i) => mask & (1 << i));
      if (subset.reduce((n, [w]) => n + w, 0) <= capacity)
        expected = Math.max(
          expected,
          subset.reduce((n, [, v]) => n + v, 0),
        );
    }
    assert.equal(best, expected);
  }
  checkTrace('py-pack', cases);
});
