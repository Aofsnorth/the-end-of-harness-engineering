import assert from 'node:assert/strict';
import test from 'node:test';
import { choose, extra, envelope, validateTraffic } from '../src/v7/prompt.mts';
import { toolSession } from '../src/v7/tools.mts';

test('hybrid only adds the requested hint and drops an optional hint at the context boundary', async () => {
  const hints = { format: 'single expression', counterexample: 'use evidence' };
  assert.equal(extra(hints, false, 'format'), undefined);
  assert.equal(extra(hints, true, 'format'), 'single expression');
  assert.equal(extra(hints, true, 'initial'), undefined);
  const measure = async (s: string) => ({ input: s.length, rendered: s, systemStandalone: 1 });
  const base = 'x'.repeat(8);
  const fit = await choose(base, undefined, measure, { context: 10, maxOutput: 2 });
  assert.equal(fit.prompt, base);
  const dropped = await choose(base, 'extra', measure, { context: 10, maxOutput: 2 });
  assert.equal(dropped.dropped, true);
  assert.equal(dropped.prompt, base);
  await assert.rejects(
    choose(base + 'x', undefined, measure, { context: 10, maxOutput: 2 }),
    /context/,
  );
  assert.equal(
    (await choose('x', 'extra', measure, { context: 10, maxOutput: 2 })).prompt,
    'x\nextra',
  );
});

test('an A-B-A switch cannot carry tools, files, assistant messages, or a system prefix', () => {
  const sessions = ['model-A', 'model-B', 'model-A'].map((model) => envelope(model, 'same'));
  assert.deepEqual(sessions[0], sessions[2]);
  sessions[0].messages[0].content = 'SECRET ' + sessions[0].messages[0].content;
  for (const fields of [
    sessions[0],
    sessions[1],
    { ...sessions[2], tools: ['tool'] },
    { ...sessions[2], messages: [...sessions[2].messages, { role: 'assistant', content: 'old' }] },
  ])
    assert.throws(() => validateTraffic(fields, 'model-A', 'same'));
  assert.ok(!JSON.stringify(sessions.slice(1)).includes('SECRET'));
  validateTraffic(sessions[2], 'model-A', 'same');
});

test('controller capabilities are checked on every invocation and invalid work does not spend a check', () => {
  let calls = 0;
  const session = toolSession(
    ['readPublic', 'checkCandidate'],
    'x+y',
    () => {
      calls++;
      return 'public';
    },
    () => {},
    2,
  );
  for (const request of [
    { tool: 'readPublic', path: '../data' },
    { tool: 'shell' },
    { tool: 'checkCandidate', answer: 1 },
    { tool: 'checkCandidate', answer: 'x', private: true },
  ])
    assert.throws(() => session.run(request));
  assert.equal(calls, 0);
  assert.equal(session.run({ tool: 'readPublic' }), 'x+y');
  assert.equal(session.run({ tool: 'checkCandidate', answer: 'x' }), 'public');
  assert.throws(() => session.run({ tool: 'checkCandidate', answer: 'x' }), /budget/);
  session.close();
  assert.throws(() => session.run({ tool: 'readPublic' }));
  assert.throws(() =>
    toolSession(
      ['readPublic'],
      'new',
      () => '',
      () => {},
      1,
    ).run({ tool: 'checkCandidate', answer: 'x' }),
  );
});
