import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { requestBody, parseReply } from '../src/api/gateway.mts';
import { plan } from '../src/api/plan.mts';
import { envelope } from '../src/v7/prompt.mts';
import { arms, trial } from '../src/api/trial.mts';
import { calibrate } from '../src/v6/setup.mts';

test('API pilot forwards only the approved Pi text and normalized cwd', () => {
  const options = plan();
  const request = envelope(options.model, 'question');
  request.messages[0].content = request.messages[0].content.replace(
    '/workspace',
    'C:/private/location',
  );
  const body = requestBody(options, 'question', { ...request, apiKey: 'fixture' });
  assert.equal(JSON.stringify(body).includes('private'), false);
  assert.equal(JSON.stringify(body).includes('fixture'), false);
  assert.throws(() => requestBody(options, 'question', { ...request, tools: ['shell'] }));
  assert.throws(() => requestBody(options, 'tampered', request));
  assert.throws(() => requestBody(options, 'question', { ...request, model: 'other' }));
});
test('API pilot refuses missing usage, inconsistent billing and tool calls', () => {
  const raw = {
    model: 'example',
    choices: [{ message: { role: 'assistant', content: ' x ' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 11, completion_tokens: 2, total_tokens: 13 },
  };
  assert.deepEqual(parseReply(raw), {
    answer: 'x',
    finish: 'stop',
    model: 'example',
    input: 11,
    output: 2,
    cached: null,
  });
  assert.throws(() => parseReply({ ...raw, usage: undefined }));
  assert.throws(() => parseReply({ ...raw, usage: { ...raw.usage, total_tokens: 15 } }));
  assert.throws(() =>
    parseReply({
      ...raw,
      choices: [{ ...raw.choices[0], message: { ...raw.choices[0].message, tool_calls: [{}] } }],
    }),
  );
});
test('API pilot reproduces a structural fixture and rejects tampering without network requests', async () => {
  const cfg = plan();
  const slot = cfg.order.find((s) => s.arm === 'pi');
  assert(slot);
  for (const task of new Set(cfg.order.map((s) => s.task))) {
    assert.deepEqual(
      new Set(cfg.order.filter((s) => s.task === task).map((s) => s.arm)),
      new Set(arms),
    );
  }
  const program = calibrate().selected;
  const ask = async () =>
    parseReply({
      model: 'fixture',
      choices: [{ message: { role: 'assistant', content: '0' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 50, completion_tokens: 1 },
    });
  const row = await trial(slot, program, cfg.maxOutput, { ask });
  assert.deepEqual(await trial(slot, program, cfg.maxOutput, { events: row.events }), row);
  row.events.pop();
  await assert.rejects(trial(slot, program, cfg.maxOutput, { events: row.events }), /Trace/);
});
