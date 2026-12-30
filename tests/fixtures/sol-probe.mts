// Loaded only under Node permissions by tests/sol-components.mts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const source = process.argv[2];
assert.ok(source && process.permission);
assert.equal(process.permission.has('child'), false);
assert.equal(process.permission.has('net'), false);
assert.equal(process.permission.has('fs.write', source), false);
const load = (file: string): Promise<Record<string, unknown>> =>
  import(pathToFileURL(join(source, file)).href);
const { registerConfiguredFeatures } = await load('src/sol-pi/index.ts');
const { loadSolPiConfig } = await load('src/sol-pi/config.ts');
const helpers = await load('tests/helpers.ts');
assert.equal(typeof registerConfiguredFeatures, 'function');
assert.equal(typeof loadSolPiConfig, 'function');

type Data = Record<string, unknown>;
interface Session {
  sessionManager: { appendMessage(event: Data): string };
  registeredTools: { name: string }[];
  sentMessages: unknown[];
  emit(name: string, event: Data, ctx: Data): Promise<unknown>;
  emitContext(messages: Data[], ctx: Data): Promise<unknown[]>;
  tool(name: string): {
    execute(
      id: string,
      params: Data,
      signal: undefined,
      onUpdate: undefined,
      ctx: Data,
    ): Promise<unknown>;
  };
}

function object(value: unknown): Data {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value));
  return value as Data;
}
function body(value: unknown) {
  const { content } = object(value);
  assert.ok(Array.isArray(content));
  return content
    .map((c: unknown) => {
      const text = object(c).text;
      assert.equal(typeof text, 'string');
      return text;
    })
    .join('\n');
}
function registry() {
  const model = { provider: 'offline', id: 'synthetic', maxTokens: 96 };
  const quote = 'ERROR: missing branch';
  const log = `${quote}\n${'diagnostic row\n'.repeat(390)}`;
  let attempts = 0;
  return {
    model,
    log,
    quote,
    count: () => attempts,
    modelRegistry: {
      find: (provider: string, id: string) =>
        provider === model.provider && id === model.id ? model : undefined,
      async complete(target: unknown, request: unknown) {
        assert.equal(target, model);
        const messages = object(request).messages;
        assert.ok(Array.isArray(messages));
        const text = body(messages[0]);
        const hash = createHash('sha256').update(log).digest('hex');
        assert.ok(text.includes(`source_sha256=${hash}`) && text.includes(log));
        const receipt = {
          schema: 'sol-pi-evidence-receipt/1',
          source_sha256: hash,
          status: 'failure',
          uncertain: false,
          evidence: [{ kind: 'failure', quote: attempts++ === 0 ? quote : 'ERROR: invented' }],
        };
        return {
          model: model.id,
          provider: model.provider,
          stopReason: 'stop',
          usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0 },
          content: [{ type: 'text', text: JSON.stringify(receipt) }],
        };
      },
    },
  };
}

const features = [
  'actionFusion',
  'observationPack',
  'evidencePreservingReducer',
  'onlineContextCompact',
];
for (const name of [...features, 'combined']) {
  const active = (key: string) => name === 'combined' || name === key;
  const dir = join(process.cwd(), name);
  mkdirSync(dir);
  const provider = registry();
  const pi = new (helpers.FakePi as new () => Session)();
  const settings = { compaction: { keepRecentTokens: 1, reserveTokens: 256 } };
  Object.assign(pi, { getSettings: () => settings });
  const config = {
    version: 1,
    ...Object.fromEntries(features.map((f) => [f, active(f)])),
    evidencePreservingReducerProvider: provider.model.provider,
    evidencePreservingReducerModel: provider.model.id,
    cacheWriteReadRatio: 12.5,
  };
  writeFileSync(join(dir, 'sol-pi.json'), JSON.stringify(config));
  const effective = (loadSolPiConfig as (cwd: string, agent: string) => Data)(dir, dir);
  assert.deepEqual(effective, config);
  let follows = 0;
  const operations = {
    async exec(command: string, cwd: string, options: { onData: (buf: Buffer) => void }) {
      // This capability only checks the known file. Never invoke a command interpreter.
      assert.equal(command, 'verify-fixture');
      assert.equal(cwd, dir);
      assert.equal(readFileSync(join(dir, 'sample.txt'), 'utf8'), 'fixture');
      follows++;
      options.onData(Buffer.from('checked in memory'));
      return { exitCode: 0 };
    },
  };
  (registerConfiguredFeatures as (pi: Session, cfg: Data, bash: Data) => void)(pi, effective, {
    operations,
  });
  let aborts = 0;
  let compactions = 0;
  const ctx = (helpers.fakeToolContext as (root: string, options: Data) => Data)(dir, {
    cwd: dir,
    modelRegistry: provider.modelRegistry,
    model: provider.model,
    isIdle: () => true,
    getContextUsage: () => ({ tokens: 4000, contextWindow: 4096, percent: 97.65625 }),
    abort: () => {
      aborts++;
    },
    compact: (options: { onComplete: (info: Data) => void }) => {
      compactions++;
      options.onComplete({ summary: 'synthetic summary' });
    },
  });
  Object.assign(pi, { sessionManager: ctx.sessionManager });
  const call = (tool: string, id: string, input: Data) =>
    pi.tool(tool).execute(id, input, undefined, undefined, ctx);
  const emit = (type: string, event: Data) => pi.emit(type, { type, ...event }, ctx);
  await emit('session_start', {});
  const expected = [
    ...(active('actionFusion') ? ['edit', 'write'] : []),
    ...(active('observationPack') ? ['obs_recall'] : []),
    ...(active('onlineContextCompact') ? ['update_plan'] : []),
  ];
  assert.deepEqual(
    pi.registeredTools.map((t) => t.name),
    expected,
  );
  if (active('actionFusion')) {
    const then_run = { command: 'verify-fixture' };
    const result = await call('write', 'fuse', {
      path: 'sample.txt',
      content: 'fixture',
      then_run,
    });
    assert.match(body(result), /\[then_run:succeeded\][\s\S]*checked in memory/);
    await assert.rejects(
      call('edit', 'miss', {
        path: 'missing.txt',
        edits: [{ oldText: 'a', newText: 'b' }],
        then_run,
      }),
      /then_run:skipped/,
    );
    assert.equal(follows, 1);
  }
  if (active('observationPack')) {
    const large =
      'start\n' + ('UTF-8 testing português: versão fixa. '.repeat(3) + '\n').repeat(95) + 'end\n';
    assert.ok(Buffer.byteLength(large) > 10240);
    const message = {
      role: 'toolResult',
      toolCallId: 'test',
      toolName: 'read',
      isError: false,
      content: [{ type: 'text', text: large }],
    };
    const projection = async () => body((await pi.emitContext([message], ctx))[0]);
    assert.equal(await projection(), large);
    assert.equal(await projection(), large);
    const packed = await projection();
    assert.equal(await projection(), packed);
    assert.ok(packed.length < large.length);
    const id = packed.match(/obs_[a-f0-9]{24}/)?.[0];
    assert.ok(id);
    const page = await call('obs_recall', 'recall', { id });
    assert.equal(body(page).split('\n').slice(2).join('\n'), large);
    assert.equal(body(message), large);
  }
  const diagnostic = {
    toolName: 'bash',
    toolCallId: 'event',
    input: { command: 'pytest -q' },
    isError: true,
    content: [{ type: 'text', text: provider.log }],
  };
  const reduced = await emit('tool_result', diagnostic);
  if (active('evidencePreservingReducer')) {
    assert.ok(body(reduced).includes(provider.quote));
    assert.ok(body(reduced).includes('sol_pi_evidence_receipt_v1'));
    assert.equal(await emit('tool_result', diagnostic), undefined);
    assert.equal(body(diagnostic), provider.log);
    assert.equal(provider.count(), 2);
  } else {
    assert.equal(reduced, undefined);
    assert.equal(provider.count(), 0);
  }
  if (active('onlineContextCompact')) {
    const messages = [
      { role: 'user', content: 'x'.repeat(8000), timestamp: 1 },
      {
        role: 'assistant',
        content: [{ type: 'text', text: 'y'.repeat(2000) }],
        stopReason: 'stop',
        timestamp: 2,
      },
    ];
    for (const message of messages) pi.sessionManager.appendMessage(message);
    await pi.emitContext(messages, ctx);
    await emit('before_provider_request', { payload: {} });
    const step = { id: '1', goal: 'verify' };
    await call('update_plan', 'open', { steps: [{ ...step, status: 'in_progress' }] });
    assert.equal(aborts, 0);
    await call('update_plan', 'done', { steps: [{ ...step, status: 'completed' }] });
    await emit('turn_end', {
      message: messages[1],
      toolResults: [{ toolName: 'update_plan', toolCallId: 'done', isError: false }],
    });
    assert.equal(aborts, 1);
    await emit('agent_settled', {});
    assert.equal(compactions, 1);
    assert.equal(pi.sentMessages.length, 1);
  }
  console.log(name);
}
