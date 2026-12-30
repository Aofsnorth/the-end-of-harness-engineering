import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { Worker } from 'node:worker_threads';
import { selectPolicy, type Observation } from '../src/v7/policy.mts';
import { PolicyStore, transferProposal } from '../src/v7/snapshots.mts';

const A = 'a'.repeat(64),
  B = 'b'.repeat(64);
const parent = { initialChecks: 16 },
  child = { initialChecks: 32 };
const row: Observation = {
  task: 'a',
  split: 'validation',
  passed: true,
  error: null,
  tokens: 100,
  calls: 1,
  ms: 100,
};
const gate = { timeTolerance: 0, tokenTolerance: 0 };
const accepted = selectPolicy(parent, child, [row], [{ ...row, ms: 60 }], gate);

function workspace(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'v7 policy '));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return root;
}

test('V7 copied snapshots are rejected even under an otherwise valid profile directory', (t) => {
  const root = workspace(t);
  const source = new PolicyStore(root, A);
  const target = new PolicyStore(root, B);
  const base = source.initialize(parent);
  copyFileSync(join(root, A, 'genesis.json'), join(root, B, 'genesis.json'));
  assert.throws(() => target.current(), /profile/);
  assert.throws(() => target.load(base.digest), /profile/);
  assert.deepEqual(source.current(), base);
});

test('V7 append-only snapshots allow explicit rollback and reject stale parents', (t) => {
  const store = new PolicyStore(workspace(t), A);
  assert.equal(store.current(), null);
  const start = store.initialize(parent);
  assert.throws(() => store.initialize(parent));
  const rejected = selectPolicy(
    parent,
    child,
    [row],
    [{ ...row, error: 'timeout', passed: false }],
    gate,
  );
  assert.deepEqual(store.commit(start.digest, rejected), start);
  assert.throws(() => store.commit(start.digest, { ...accepted, selected: { initialChecks: 0 } }));
  const next = store.commit(start.digest, accepted);
  assert.deepEqual(next.policy, child);
  assert.equal(next.parent, start.digest);
  assert.throws(() => store.commit(start.digest, accepted), /stale/i);
  assert.deepEqual(store.load(start.digest), start);
  const rollback = store.rollback(next.digest, start.digest);
  assert.deepEqual(rollback.policy, start.policy);
  assert.notEqual(rollback.digest, start.digest);
  assert.equal(rollback.parent, next.digest);
  assert.deepEqual(store.current(), rollback);
  assert.throws(() => store.commit(start.digest, accepted), /stale/i);
});

test('V7 transfer carries only the validated scalar, never activates a source checkpoint', (t) => {
  const root = workspace(t);
  const a = new PolicyStore(root, A),
    b = new PolicyStore(root, B);
  const base = a.initialize(parent);
  const source = a.commit(base.digest, accepted);
  const target = b.initialize(parent);
  const proposal = transferProposal(source, A, B);
  assert.deepEqual(proposal, child);
  assert.throws(() => b.load(source.digest));
  assert.deepEqual(b.current(), target);
  assert.deepEqual(a.load(base.digest), base);
  for (const bad of [
    { ...source, memory: 'foreign' },
    { ...source, policy: { ...child, answer: 'secret' } },
    { ...source, profile: B },
    { ...source, schema: 'obsolete' },
    { ...source, digest: base.digest },
    { ...source, policy: parent },
    { policy: child },
  ])
    assert.throws(() => transferProposal(bad, A, B));
  assert.throws(() => transferProposal(source, A, A));
  assert.throws(() => transferProposal(source, B, A));
  assert.throws(() => transferProposal(source, A, '../'));
});

test('V7 partial writes do not advance a branch. Corrupt children fail closed without destroying parents', (t) => {
  const root = workspace(t);
  const store = new PolicyStore(root, A);
  const base = store.initialize(parent);
  writeFileSync(join(root, A, 'orphan.tmp'), '{');
  assert.deepEqual(store.current(), base);
  const next = store.commit(base.digest, accepted);
  writeFileSync(join(root, A, base.digest + '.json'), JSON.stringify({ ...next, policy: parent }));
  assert.throws(() => store.current());
  assert.deepEqual(store.load(base.digest), base);
});

test('V7 storage rejects path injection, linked directories and linked records', (t) => {
  const root = workspace(t);
  assert.throws(() => new PolicyStore(root, '../a'));
  const other = join(root, 'other');
  mkdirSync(other);
  const link = join(root, B);
  symlinkSync(other, link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => new PolicyStore(root, B));
  assert.throws(() => new PolicyStore(join(link, 'nested'), A));
  const store = new PolicyStore(root, A);
  symlinkSync(
    other,
    join(root, A, 'genesis.json'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  assert.throws(() => store.current());
});

test('V7 concurrent writers publish exactly one child for a given parent', async (t) => {
  const root = workspace(t);
  const store = new PolicyStore(root, A);
  const base = store.initialize(parent);
  const compete = () =>
    new Promise<boolean>((resolve, reject) => {
      const worker = new Worker(
        `
      import {parentPort, workerData} from 'node:worker_threads';
      import {PolicyStore} from ${JSON.stringify(new URL('../src/v7/snapshots.mts', import.meta.url).href)};
      const {root,profile,digest,decision}=workerData;
      try {
        new PolicyStore(root,profile).commit(digest,decision);
        parentPort.postMessage(true);
      } catch(error) {
        if(!/stale/i.test(error.message)) throw error;
        parentPort.postMessage(false);
      }`,
        { eval: true, workerData: { root, profile: A, digest: base.digest, decision: accepted } },
      );
      worker.once('message', resolve);
      worker.once('error', reject);
    });
  assert.deepEqual((await Promise.all([compete(), compete()])).sort(), [false, true]);
  assert.equal(store.current()?.parent, base.digest);
});
