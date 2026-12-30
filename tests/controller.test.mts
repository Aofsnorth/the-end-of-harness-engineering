import assert from 'node:assert/strict';
import test from 'node:test';
import { Budget, defaults } from '../src/budget.mts';
import { run } from '../src/controller.mts';
import { local, model, validateInput, type Provider } from '../src/bridge.mts';
import { byId } from '../src/problems.mts';
import { registry } from '../src/strategies.mts';
import { compilePatch, edit } from '../src/policy-edit.mts';
import { schedule, pilot } from '../src/design.mts';
import { breakEven, pairedCI } from '../src/statistics.mts';
const task = byId('stock');
const stub = (answer: string) => ({ answer, usage: null, request: null, tools: [] });

test('guarded JavaScript policy edits are source changes with exhaustive branch checks', () => {
  assert.deepEqual(compilePatch('failed ? 2 : 0'), [0, 2]);
  for (const s of [
    'failed ? 3 : 1',
    'failed',
    'failed ? 0 : 0',
    'return 3',
    'process.exit()',
    'failed ? 1 : 0;',
    'failed?30:0',
  ])
    assert.throws(() => compilePatch(s));
});
test('commit or rollback policy on development only, then replay the full tape offline', async () => {
  const replies = ['x-y', 'failed ? 1 : 0', 'Math.max(0,x-y)'];
  const r = await run(task, edit, {
    fixture: true,
    sol: true,
    provider: async () => stub(replies.shift() ?? ''),
  });
  assert.equal(r.result.pass, true);
  assert.equal(r.result.calls, 3);
  assert.equal(r.result.tokens, null);
  const replay = await run(task, edit, { fixture: true, sol: true, events: r.events });
  assert.deepEqual(replay, r);
  await assert.rejects(run(task, edit, { fixture: true, sol: true, events: r.events.slice(1) }));
  const altered = structuredClone(r.events);

  altered[altered.length - 1].data = { pass: false };
  await assert.rejects(
    run(task, edit, { fixture: true, sol: true, events: altered }),
    /Trace mismatch/,
  );
});
test('reservation is synchronous, excess calls and double refunds are rejected', () => {
  const budget = new Budget({ ...defaults, tokens: 4096 }, () => 0);
  const release = budget.take();
  assert.throws(() => budget.take(), /budget/);
  release(30);
  assert.equal(budget.remaining().tokens, 4066);
  assert.throws(() => release(0));
  assert.throws(() => budget.take());
});
test('logical fan-out is serialized for one GPU and replayed in schedule order', async () => {
  let active = 0;
  let peak = 0;
  const provider: Provider = async () => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, 5));
    --active;
    return stub('Math.max(x-y,0)');
  };
  const options = { sol: true, fixture: true };
  const row = await run(task, registry.independent, { ...options, provider });
  assert.equal(peak, 1);
  assert.equal(row.result.calls, 2);
  assert.deepEqual(await run(task, registry.independent, { ...options, events: row.events }), row);
});
test('timeout, provider fault, cancellation and budget exhaustion do not become success', async () => {
  const abort = new AbortController();
  abort.abort();
  const provider: Provider = async () => {
    throw Error('not logged');
  };
  const options = { fixture: true, sol: false, provider };
  assert.equal((await run(task, registry.pi, options)).result.error, 'provider');
  assert.equal(
    (await run(task, registry.pi, { ...options, signal: abort.signal })).result.error,
    'cancelled',
  );
  await assert.rejects(local(12345)('probe', false, 500, abort.signal));
  const timeout = await run(task, registry.pi, {
    ...options,
    limits: { ...defaults, ms: 5, reserveMs: 1 },
    provider: async () => {
      await new Promise((r) => setTimeout(r, 20));
      return stub('Math.max(x-y,0)');
    },
  });
  assert.equal(timeout.result.error, 'timeout');
  assert.equal(timeout.result.pass, false);
  const exhausted = await run(task, registry.pi, { ...options, limits: { ...defaults, calls: 0 } });
  assert.equal(exhausted.result.error, 'budget');
  assert.equal(exhausted.result.calls, 0);
});
test('normalize Pi wire format and erase temporary path, reject tools or model drift', () => {
  const wire = {
    model,
    messages: [
      { role: 'system', content: '<cwd>private</cwd>' },
      { role: 'user', content: [{ type: 'text', text: 'Message' }] },
    ],
  };
  assert.deepEqual(
    validateInput(wire, false).request.messages.map((x) => x.content),
    ['<cwd>/workspace</cwd>', 'Message'],
  );
  assert.throws(() => validateInput(wire, true));
  assert.throws(() => validateInput({ ...wire, model: 'other' }, false));
  assert.throws(() => validateInput({ ...wire, tools: [{ function: { name: 'shell' } }] }, false));
});
test('balanced blocked order, statistical guards and separate break-even threshold', () => {
  assert.deepEqual(schedule(pilot), schedule(pilot));
  assert.equal(new Set(schedule(pilot).map((r) => JSON.stringify(r))).size, 36);
  assert.throws(() => schedule({ ...pilot, tasks: ['midpoint'] }));
  assert.throws(() => schedule({ ...pilot, tasks: ['cycle', 'cycle'] }));
  assert.deepEqual(breakEven(120, 20), { recover: 6, netPositive: 7 });
  for (const s of [0, -1]) assert.equal(breakEven(120, s), null);
  assert.equal(pairedCI([0, 1, -1]), null);
  assert.deepEqual(pairedCI(Array(12).fill(1)), [1, 1]);
});
