import type { ServerResponse } from 'node:http';
import { record, type Measurement } from '../bridge.mts';

export type Protocol = 'openai' | 'anthropic';

export function protocolFor(url: string | undefined): Protocol {
  const path = url?.split('?', 1)[0];
  if (path === '/v1/chat/completions') return 'openai';
  if (path === '/v1/messages') return 'anthropic';
  throw Error('Unknown endpoint');
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) throw Error('Expected plain text');
  return value
    .map((v) => {
      if (!record(v) || v.type !== 'text' || typeof v.text !== 'string')
        throw Error('Unexpected CLI content');
      return v.text;
    })
    .join('\n');
}

export function normalize(body: unknown, model: string, prompt: string, cwd: string) {
  if (
    !record(body) ||
    body.model !== model ||
    !Array.isArray(body.messages) ||
    (body.tools !== undefined && (!Array.isArray(body.tools) || body.tools.length !== 0))
  )
    throw Error('Unexpected model or tools');
  const system = body.system ? [text(body.system)] : [];
  const rest = [...body.messages];
  while (rest[0]?.role === 'system') system.push(text(rest.shift().content));
  if (
    system[0]?.startsWith('You are an AI agent powered by DeepSeek Harness.') &&
    rest.length === 2 &&
    rest[1]?.role === 'user'
  ) {
    const reminder = text(rest[1].content);
    if (
      !reminder.startsWith(
        '<system-reminder>\nThe following information describes your current session:',
      ) ||
      !reminder.endsWith('</system-reminder>')
    )
      throw Error('Unexpected session reminder');
    system.push(reminder);
    rest.pop();
  }
  if (rest.length !== 1 || rest[0]?.role !== 'user') throw Error('Extra turns');
  const user = text(rest[0].content);
  const policy =
    'You are evaluating a small code fix. Follow the user format. Return only your final answer.';
  if (
    system[0]?.startsWith('You are MiniMax Code in lightweight mode,') &&
    user.startsWith('<system-reminder>\n<agent-context>') &&
    user.endsWith('</system-reminder>\n\n' + prompt)
  ) {
    // Preserve the CLI wrapper as context and keep the exact task in the user message.
    const wrapper = user
      .slice(0, -prompt.length)
      .trimEnd()
      .replace(/^ {2}sessionId: mvs_[0-9a-f]+$/gm, '  sessionId: local')
      .replace(/^ {2}date: (\w+ \w+ \d+ \d{4}) .+$/gm, '  date: $1');
    system.push(wrapper);
    if (!system.join('\n').includes(policy)) system.push(policy);
  } else if (user !== prompt) throw Error('Different user prompt');
  const content = system
    .join('\n')
    .replaceAll(cwd, '/workspace')
    .replaceAll(cwd.replaceAll('\\', '/'), '/workspace')
    .replaceAll(cwd.replaceAll('\\', '\\\\'), '/workspace');
  if (
    !content.includes(policy) ||
    /users[\\/]|bearer |\bsk-[a-z0-9]{16,}|(?:api[_-]?key|password|authorization)\s*[=:"]/i.test(
      content,
    )
  )
    throw Error('Empty or sensitive system message');
  return {
    model,
    tools: [],
    messages: [
      { role: 'system', content },
      { role: 'user', content: prompt },
    ],
  };
}

export function reply(
  res: ServerResponse,
  protocol: Protocol,
  model: string,
  usage: Measurement,
  stream: boolean,
) {
  const out = usage.text;
  const json = (payload: unknown) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
  };
  if (stream)
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  if (protocol === 'anthropic') {
    const reason = usage.finish === 'length' ? 'max_tokens' : 'end_turn';
    const msg = {
      id: 'msg_local',
      type: 'message',
      role: 'assistant',
      model,
      stop_sequence: null,
      usage: { input_tokens: usage.input, output_tokens: usage.output },
    };
    if (!stream)
      return json({ ...msg, content: [{ type: 'text', text: out }], stop_reason: reason });
    const send = (type: string, data: object) =>
      res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n');
    send('message_start', {
      message: {
        ...msg,
        content: [],
        stop_reason: null,
        usage: { ...msg.usage, output_tokens: 0 },
      },
    });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: out } });
    send('content_block_stop', { index: 0 });
    send('message_delta', {
      delta: { stop_reason: reason, stop_sequence: null },
      usage: { output_tokens: usage.output },
    });
    send('message_stop', {});
    res.end();
    return;
  }
  const base = {
    id: 'chatcmpl-local',
    model,
    created: Math.floor(Date.now() / 1000),
    object: stream ? 'chat.completion.chunk' : 'chat.completion',
  };
  const message = { role: 'assistant', content: out };
  const cost = {
    prompt_tokens: usage.input,
    completion_tokens: usage.output,
    total_tokens: usage.input + usage.output,
  };
  if (!stream)
    return json({
      ...base,
      choices: [{ index: 0, message, finish_reason: usage.finish }],
      usage: cost,
    });
  const send = (data: object) =>
    res.write('data: ' + JSON.stringify({ ...base, ...data }) + '\n\n');
  send({ choices: [{ index: 0, delta: message, finish_reason: null }] });
  send({ choices: [{ index: 0, delta: {}, finish_reason: usage.finish }], usage: cost });
  res.end('data: [DONE]\n\n');
}
