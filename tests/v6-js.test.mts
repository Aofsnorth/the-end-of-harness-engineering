import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getQuickJS } from 'quickjs-emscripten';
import { fileHash } from '../src/manifest.mts';
import { inspect } from '../src/sandbox.mts';
import { js } from '../src/v6/js.mts';

const manifest = 'data/v6/js/sources.json';
function verifyOrigin() {
  assert.equal(
    fileHash(manifest),
    'e115f162ec2c752009089b676a385e5d784333972966a8f7dff948384a10a7b5',
  );
  const files: { file: string; normalized: string }[] = JSON.parse(readFileSync(manifest, 'utf8'));
  for (const item of files) assert.equal(fileHash('data/v6/js/' + item.file), item.normalized);
  for (const c of js) assert.ok(files.some((item) => c.source === 'data/v6/js/' + item.file));
}

// Only these reviewed adapters enter QuickJS alongside the pinned source. Never inject a worker answer.
const adapters: Record<string, string> = {
  'js-center': 'return module.exports({right:y,bottom:1},{}).x',
  'js-progress': 'return module.exports(3/8,x,y)',
  'js-wrap': 'return module.exports(x,0,y)',
  'js-fit': `
    const target = {
      width:y, height:1,
      setSize(w,h) { this.width=w; this.height=h; },
      setPosition() { return this; }
    };
    return module.exports(target, {width:x,height:1,right:x,bottom:1}).height;`,
};
const dependencies = `
  const module = {exports:null};
  function require(name) {
    if(name==='../point/Point') return class Point {};
    if(name==='./Clamp') return (v,min,max)=>Math.max(min,Math.min(max,v));
    if(name==='./GetAspectRatio') return (rect)=>rect.width/rect.height;
    throw Error('Unexpected dependency');
  }`;

test('every historical Phaser branch matches its broken numerical projection on all inputs', async () => {
  verifyOrigin();
  const vm = await getQuickJS();
  assert.equal(js.length, 4);
  for (const { task, guard, held, source } of js) {
    const inputs = [...task.examples, ...guard, ...held];
    const code = readFileSync(source, 'utf8');
    const script = [
      dependencies,
      code,
      'function compute(x,y){',
      adapters[task.id],
      '}',
      JSON.stringify(inputs.map(([x, y]) => [x, y])) + '.map(([x,y])=>compute(x,y))',
    ].join('\n');
    const outputs: unknown = vm.evalCode(script, { memoryLimitBytes: 2 * 1024 * 1024 });
    assert.ok(
      Array.isArray(outputs) && outputs.length === inputs.length && outputs.every(Number.isFinite),
    );
    assert.equal(
      inspect(
        task,
        task.original,
        inputs.map(([x, y], i) => [x, y, outputs[i]]),
      ),
      '',
      task.id,
    );
    assert.notEqual(inspect(task, task.original), '', task.id);
  }
});

test('Phaser reference expressions satisfy all three separated case sets', () => {
  const repairs: Record<string, string> = {
    'js-center': '(x+y)/2',
    'js-fit': 'x/y',
    'js-progress': '(5*x+3*y)/8',
    'js-wrap': 'x%y',
  };
  for (const { task, guard, held } of js) {
    assert.equal(
      inspect(task, repairs[task.id], [...task.examples, ...guard, ...held]),
      '',
      task.id,
    );
    assert.notEqual(inspect(task, task.original, guard), '', task.id);
    assert.notEqual(inspect(task, task.original, held), '', task.id);
  }
});
