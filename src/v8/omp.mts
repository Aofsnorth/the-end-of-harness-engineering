import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { address } from '../../pi.mts';
import { parseReply, type Reply } from '../api/gateway.mts';
import { record } from '../bridge.mts';

const instruction =
  'You are evaluating a small code fix. Follow the user format. Return only your final answer.';
const bearer = 'Bearer offline-test';
const maxOutput = 96;

function cleanup(root: string, home: string) {
  if (dirname(home) !== root || realpathSync(home) !== home) throw Error('unsafe-omp-cleanup');
  rmSync(home, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}

async function isolated<T>(
  action: (cwd: string, agent: string, env: NodeJS.ProcessEnv, exe: string) => Promise<T>,
) {
  const exe = process.env.TEOHE_OMP_EXE ?? join(process.env.LOCALAPPDATA ?? '', 'omp', 'omp.exe');
  if (!isAbsolute(exe)) throw Error('omp-installation');
  const root = realpathSync(tmpdir());
  const home = mkdtempSync(join(root, 'teohe-omp-'));
  const cwd = join(home, 'work');
  const agent = join(home, 'agent');
  const system = process.env.SystemRoot ?? 'C:\\Windows';
  try {
    mkdirSync(cwd);
    mkdirSync(agent);
    return await action(
      cwd,
      agent,
      {
        PATH: join(system, 'System32'),
        SystemRoot: system,
        HOME: home,
        USERPROFILE: home,
        LOCALAPPDATA: home,
        APPDATA: home,
        TMP: home,
        TEMP: home,
        PI_CODING_AGENT_DIR: agent,
        OMP_AGENT_DIR: agent,
        NO_PROXY: 'localhost,127.0.0.1',
        HTTP_PROXY: 'http://127.0.0.1:1',
        HTTPS_PROXY: 'http://127.0.0.1:1',
        PI_OFFLINE: '1',
        OMP_OFFLINE: '1',
        NO_COLOR: '1',
        CI: 'true',
        DO_NOT_TRACK: '1',
      },
      exe,
    );
  } finally {
    cleanup(root, home);
  }
}

function execute(
  exe: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
  prompt = '',
) {
  return new Promise<string>((accept, reject) => {
    const fail = () => reject(Error('omp-execution'));
    const child = execFile(
      exe,
      args,
      { cwd, env, signal, windowsHide: true, maxBuffer: 1024 * 1024 },
      (error, stdout) => (error ? fail() : accept(stdout.trim())),
    );
    child.stdin?.on('error', fail);
    child.stdin?.end(prompt);
  });
}

export async function ompVersion() {
  const version = await isolated((cwd, _agent, env, exe) =>
    execute(exe, ['--version'], cwd, env, AbortSignal.timeout(15000)),
  );
  if (version !== 'omp/19.9.0') throw Error('unsupported-omp-version');
  return version.slice(4);
}

// OMP can split its native instructions across several system messages. Keep
// their order and its reminder, replacing ephemeral host metadata only.
export function ompRequest(raw: unknown, model: string, prompt: string, cwd: string) {
  if (
    !record(raw) ||
    raw.model !== model ||
    raw.stream !== true ||
    raw.max_completion_tokens !== maxOutput ||
    !Array.isArray(raw.messages) ||
    raw.messages.length < 2 ||
    (raw.tools !== undefined && (!Array.isArray(raw.tools) || raw.tools.length))
  )
    throw Error('unexpected-omp-request');
  const system = raw.messages.slice(0, -1).map((m: unknown) => {
    if (!record(m) || m.role !== 'system' || typeof m.content !== 'string')
      throw Error('unexpected-omp-role');
    return m.content;
  });
  const user = raw.messages.at(-1);
  const parts = user?.content;
  if (
    user?.role !== 'user' ||
    !Array.isArray(parts) ||
    parts.length !== 2 ||
    parts[0]?.type !== 'text' ||
    typeof parts[0].text !== 'string' ||
    parts[1]?.type !== 'text' ||
    parts[1].text !== prompt
  )
    throw Error('unexpected-omp-prompt');
  const reminder = parts[0].text.replaceAll(cwd.replaceAll('\\', '/'), '/workspace');
  if (
    !/^<system-reminder>\nToday: \d{4}-\d\d-\d\d; current working directory: '\/workspace'\. Do not repeat this information in your reply\.\n<\/system-reminder>$/.test(
      reminder,
    )
  )
    throw Error('unexpected-omp-reminder');
  const content = [...system, reminder]
    .join('\n')
    .replace(/^- (OS|Arch): .+$/gm, '- $1: [redacted]');
  if (
    !content.includes(instruction) ||
    /\b[a-z]:[\\/]|\\\\|\/(?:home|tmp|private|users)\/|teohe-omp-|\bsk-[\w-]{8,}|\bbearer\s|(?:api[_-]?key|password|authorization)\s*[=:"]/i.test(
      content,
    )
  )
    throw Error('private-omp-context');
  return {
    model,
    messages: [
      { role: 'system', content },
      { role: 'user', content: prompt },
    ],
    tools: [],
    stream: false,
    max_tokens: maxOutput,
  };
}

function respond(res: ServerResponse, model: string, reply: Reply) {
  const base = {
    id: 'omp-loopback',
    object: 'chat.completion.chunk',
    model,
    created: Math.floor(Date.now() / 1000),
  };
  const usage = {
    prompt_tokens: reply.input,
    completion_tokens: reply.output,
    total_tokens: reply.input + reply.output,
  };
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  for (const part of [
    {
      choices: [
        { index: 0, delta: { role: 'assistant', content: reply.answer }, finish_reason: null },
      ],
    },
    { choices: [{ index: 0, delta: {}, finish_reason: reply.finish }], usage },
  ])
    res.write('data: ' + JSON.stringify({ ...base, ...part }) + '\n\n');
  res.end('data: [DONE]\n\n');
}

export async function runOmp(
  model: string,
  prompt: string,
  port: number,
  ms: number,
): Promise<string> {
  const url = address(port) + '/chat/completions';
  if (!/^[\w][\w./-]{0,99}$/.test(model) || !prompt.trim() || !Number.isSafeInteger(ms) || ms < 1)
    throw Error('invalid-omp-request');
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(ms)]);
  return isolated(async (cwd, agent, env, exe) => {
    let calls = 0;
    let captured: string | undefined;
    let reason = 'omp-execution';
    const server = createServer(async (req, res) => {
      // Decline local discovery probes. Only one chat POST can reach the proxy.
      if (
        req.method !== 'POST' ||
        req.url !== '/v1/chat/completions' ||
        req.headers.origin !== undefined ||
        req.headers.host !== '127.0.0.1:' + req.socket.localPort ||
        req.headers.authorization !== bearer ||
        ++calls !== 1
      ) {
        res.writeHead(403).end();
        return;
      }
      try {
        reason = 'omp-envelope';
        const chunks: Buffer[] = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 131072) throw Error();
          chunks.push(chunk);
        }
        const body = ompRequest(
          JSON.parse(Buffer.concat(chunks).toString('utf8')),
          model,
          prompt,
          cwd,
        );
        reason = 'omp-gateway';
        const response = await fetch(url, {
          method: 'POST',
          signal,
          redirect: 'error',
          headers: { 'Content-Type': 'application/json', Authorization: bearer },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw Error();
        const reply = parseReply(await response.json());
        reason = 'omp-output';
        captured = reply.answer;
        respond(res, model, reply);
      } catch {
        if (!res.headersSent) res.writeHead(400).end();
      }
    });
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening', { signal });
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw Error();
      const config = {
        providers: {
          loopback: {
            api: 'openai-completions',
            baseUrl: address(addr.port),
            apiKey: 'offline-test',
            models: [
              {
                id: model,
                name: model,
                contextWindow: 4096,
                maxTokens: maxOutput,
                input: ['text'],
                reasoning: false,
              },
            ],
          },
        },
      };
      writeFileSync(join(agent, 'models.yml'), JSON.stringify(config), { flag: 'wx' });
      const args = [
        '--offline',
        '--no-tools',
        '--no-extensions',
        '--no-lsp',
        '--no-pty',
        '--no-session',
        '--no-context-files',
        '--no-skills',
        '--no-rules',
        '--no-title',
        '--untrusted-project',
        '--no-prewalk',
        '--no-judge',
        '--no-spotlight',
        '--thinking',
        'off',
        '--model',
        'loopback/' + model,
        '--append-system-prompt',
        instruction,
        '--print',
      ];
      const answer = await execute(exe, args, cwd, env, signal, prompt);
      if (calls !== 1 || captured === undefined || answer !== captured) throw Error();
      return answer;
    } catch {
      throw Error(signal.aborted ? 'timeout' : reason);
    } finally {
      controller.abort();
      server.close();
      server.closeAllConnections();
    }
  });
}
