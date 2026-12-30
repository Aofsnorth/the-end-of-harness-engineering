import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, protocolFor } from '../src/harness/wire.mts';

const instruction =
  'You are evaluating a small code fix. Follow the user format. Return only your final answer.';
const cwd = 'C:\\Users\\fixture\\temp';
const task = 'Compute x + y.';
const user = { role: 'user', content: task };
const system = { role: 'system', content: instruction + '\nCWD: ' + cwd };
const payload = { model: 'fixture', messages: [system, user] };
const decode = (p: unknown) => normalize(p, 'fixture', task, cwd);

test('local CLI gateway retains operator and user instructions while normalizing the workdir', () => {
  assert.equal(protocolFor('/v1/messages?beta=true'), 'anthropic');
  assert.equal(protocolFor('/v1/chat/completions'), 'openai');
  assert.throws(() => protocolFor('/v1/elsewhere'));
  const anthropic = decode({
    model: 'fixture',
    system: [{ type: 'text', text: system.content }],
    messages: [{ role: 'user', content: [{ type: 'text', text: task }] }],
    tools: [],
  });
  assert.deepEqual(anthropic, decode(payload));
  assert.equal(anthropic.messages[0].content, instruction + '\nCWD: /workspace');
  assert.equal(anthropic.messages[1].content, task);
});

test('CLI gateway rejects hidden tools, extra turns, altered tasks and credential-like text', () => {
  for (const change of [
    { tools: [{ name: 'read' }] },
    { model: 'wrong' },
    { messages: [system, user, user] },
    { messages: [system, { ...user, content: task + ' extra' }] },
    { messages: [{ role: 'system', content: instruction + '\nAuthorization: secret' }, user] },
    { messages: [{ role: 'system', content: instruction + '\nC:\\Users\\unexpected' }, user] },
  ]) {
    assert.throws(() => decode({ ...payload, ...change }));
  }
});

test('MiniMax reminder is retained, normalized and cannot replace the task', () => {
  const header = 'You are MiniMax Code in lightweight mode, test.';
  const prefix =
    '<system-reminder>\n<agent-context>\n  sessionId: mvs_1a2b\n</agent-context>\n</system-reminder>\n\n';
  const messages = [
    { role: 'system', content: header },
    { role: 'user', content: prefix + task },
  ];
  const request = decode({ ...payload, messages });
  assert.match(request.messages[0].content, /sessionId: local/);
  assert.ok(request.messages[0].content.includes(instruction));
  assert.equal(request.messages[1].content, task);
  assert.throws(() =>
    decode({ ...payload, messages: [messages[0], { ...user, content: prefix + 'other' }] }),
  );
});

test('only a DeepSeek session reminder can be moved from its extra message', () => {
  const persona = {
    role: 'system',
    content: 'You are an AI agent powered by DeepSeek Harness.\n' + instruction,
  };
  const reminder = {
    role: 'user',
    content:
      '<system-reminder>\nThe following information describes your current session:\n' +
      JSON.stringify(cwd) +
      '\n</system-reminder>',
  };
  const request = decode({ ...payload, messages: [persona, user, reminder] });
  assert.ok(request.messages[0].content.includes('/workspace'));
  assert.equal(request.messages[1].content, task);
  assert.throws(() => decode({ ...payload, messages: [persona, user, user] }), /reminder/);
  assert.throws(() => decode({ ...payload, messages: [system, user, reminder] }), /Extra turns/);
});
