import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { getQuickJS } from 'quickjs-emscripten';
import { source } from '../sandbox.mts';

// Secondary test adapter only. Candidate text enters the VM exclusively through source().
const wasm = await getQuickJS();
type Scenario = readonly [number, number, number];
type Integration = {
  file: string;
  sha256: string;
  site: string;
  replacement: string;
  scenarios: readonly Scenario[];
  check: string;
};

const suites: Readonly<Record<string, Integration>> = {
  'js-center': {
    file: 'GetCenter.js',
    sha256: 'be81870fc00e090fe1642c6e6a2c393c6faba273492da66a2147b4b34624d41e',
    site: 'out.x = rect.right / 2;',
    replacement: 'out.x = solve(rect.left, rect.right);',
    scenarios: [
      [-31, 11, -10],
      [6, 23, 14.5],
      [-11, -6, -8.5],
      [-100, 101, 0.5],
      [12, 13, 12.5],
      [66, 80, 73],
      [0, 22, 11],
      [0, 101, 50.5],
    ],
    check: `
      const rect = {left: a, right: b, top: 0, bottom: 7};
      const out = {tag: 42};
      const result = module.exports(rect, out);
      const second = module.exports(rect);
      return result === out && out.tag === 42 && out.x === expected && out.y === 3.5 &&
        second !== out && second.x === expected && second.y === 3.5;
    `,
  },
  'js-fit': {
    file: 'FitOutside.js',
    sha256: '29c057c87a3a6341714912f4e23818116387623d2457ad291681c938601028e9',
    site: 'target.setSize(source.width, source.width * ratio);',
    replacement: 'target.setSize(source.width, solve(source.width, ratio));',
    scenarios: [
      [23, 4, 5.75],
      [33, 8, 4.125],
      [22, 16, 1.375],
      [32, 32, 1],
      [1024, 128, 8],
      [71, 1, 71],
      [3, 4, 1],
      [9, 16, 1],
    ],
    check: `
      const target = {
        width: 2*b, height: 2,
        setSize(w,h) { this.width=w; this.height=h; return this; },
        setPosition(x,y) { this.x=x; this.y=y; return this; }
      };
      const rect = {width: a, height: 1, right: a, bottom: 1};
      const out = module.exports(target,rect);
      return out === target && out.height === expected && out.width === Math.max(a,b) &&
        out.width === b*out.height && 2*out.x + out.width === a && 2*out.y + out.height === 1;
    `,
  },
  'js-progress': {
    file: 'FromPercent.js',
    sha256: '8cac46a79606c8b1125c95cb7a0fc64c6b412cc3402f8646dafc89812782c329',
    site: 'return (max - min) * percent;',
    // Only the 3/8 slice of FromPercent is specified. Other fractions have no repair claim.
    replacement: 'return solve(min, max);',
    scenarios: [
      [-32, 8, -17],
      [13, 37, 22],
      [-41, -31, -37.25],
      [-1, 2, 0.125],
      [31, 39, 34],
      [200, 202, 200.75],
      [0, 17, 6.375],
      [0, 72, 27],
    ],
    check: 'return module.exports(3/8, a, b) === expected;',
  },
  'js-wrap': {
    file: 'Wrap.js',
    sha256: 'b356c390785d2d9d33b895b86fa927221175f8021d1449c7e7f0c9067213c332',
    site: 'return value;',
    replacement: 'return min + solve(value - min, max - min);',
    scenarios: [
      [19, 19, 0],
      [7, 7, 0],
      [128, 128, 0],
      [12, 15, 12],
      [0, 25, 0],
      [1, 2, 1],
      [-3, 10, 7],
      [99, 13, 8],
    ],
    check: `
      return [-11, 0, 6].every(min => module.exports(a+min,min,b+min) === min+expected);
    `,
  },
};

// This resolver is plain JavaScript inside an isolated QuickJS context, not Node's require.
const bindings = `
  const module = {exports:null};
  function require(name) {
    if(name==='../point/Point') return class Point {};
    if(name==='./Clamp') return (v,min,max)=>Math.max(min,Math.min(max,v));
    if(name==='./GetAspectRatio') return (rect)=>rect.width/rect.height;
    throw Error('Unknown dependency');
  }`;

function patchedSource(suite: Integration) {
  const original = readFileSync('data/v6/js/' + suite.file, 'utf8').replaceAll('\r\n', '\n');
  if (
    createHash('sha256').update(original).digest('hex') !== suite.sha256 ||
    original.split(suite.site).length !== 2
  )
    throw Error('Changed Phaser integration source');
  return original.replace(suite.site, suite.replacement);
}

function run(script: string, sample: Scenario) {
  const vm = wasm.newContext();
  try {
    vm.runtime.setMemoryLimit(2 * 1024 * 1024);
    vm.runtime.setMaxStackSize(128 * 1024);
    const deadline = performance.now() + 100;
    vm.runtime.setInterruptHandler(() => performance.now() > deadline);
    const result = vm.evalCode(script + '\nNumber(test(' + sample.join(',') + '))', 'phaser.js');
    if (result.error) {
      result.error.dispose();
      return 'runtime';
    }
    try {
      return vm.getNumber(result.value) === 1 ? null : 'mismatch';
    } finally {
      result.value.dispose();
    }
  } finally {
    vm.dispose();
  }
}

type Outcome = { pass: boolean; tests: number; reason: string | null };
export function integrateJS(task: string, answer: string): Outcome {
  if (!Object.hasOwn(suites, task)) throw Error('Unknown Phaser task');
  let expression: string;
  try {
    expression = source(answer);
  } catch {
    return { pass: false, tests: 0, reason: 'format' };
  }
  const suite = suites[task];
  const script = [
    bindings,
    expression,
    patchedSource(suite),
    'function test(a,b,expected){',
    suite.check,
    '}',
  ].join('\n');
  let tests = 0;
  for (const scenario of suite.scenarios) {
    tests++;
    const reason = run(script, scenario);
    if (reason) return { pass: false, tests, reason };
  }
  return { pass: true, tests, reason: null };
}
