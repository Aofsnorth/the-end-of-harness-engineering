import { spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { arms, type Arm } from './experiment.mts';
type PiMessage = {
  role: string;
  stopReason?: string;
  errorMessage?: string;
  content: {
    type: string;
    text?: string;
  }[];
  usage?: {
    totalTokens: number;
  };
};
type PiEvent = {
  type: string;
  message?: PiMessage;
};
export function paths() {
  const root = join(homedir(), '.pi', 'agent');
  const pointer = join(root, 'install', 'current-version');
  const installed = existsSync(pointer) ? readFileSync(pointer, 'utf8').trim() : 'unknown';
  const cli =
    process.env.TEOHE_PI_JS ||
    join(
      root,
      'install',
      'releases',
      installed,
      'node_modules',
      '@earendil-works',
      'pi-coding-agent',
      'dist',
      'bundle',
      'cli.js',
    );
  const descriptor = resolve(cli, '../../../package.json');
  const pkg: unknown = existsSync(descriptor) ? JSON.parse(readFileSync(descriptor, 'utf8')) : null;
  const version =
    pkg &&
    typeof pkg === 'object' &&
    'name' in pkg &&
    pkg.name === '@earendil-works/pi-coding-agent' &&
    'version' in pkg &&
    typeof pkg.version === 'string'
      ? pkg.version
      : 'unknown';
  const isolated = resolve('.local/sol/src/sol-pi/index.ts');
  const extension =
    process.env.TEOHE_SOL_TS ||
    (existsSync(isolated)
      ? isolated
      : join(root, 'git', 'github.com', 'NVlabs', 'SoL-Pi', 'src', 'sol-pi', 'index.ts'));
  return { version, cli: resolve(cli), extension: resolve(extension) };
}
export function address(port: number) {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error('Port harus 1 sampai 65535.');
  return 'http://127.0.0.1:' + port + '/v1';
}
export async function requestPi(
  arm: Arm,
  port: number,
  model: string,
  prompt: string,
  deadlineMs: number,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const { cli, extension } = paths();
  if (!existsSync(cli) || (arm !== 'pi' && !existsSync(extension)))
    throw Error('Jalankan node cli.mts doctor dan periksa jalur file Pi atau SoL-Pi.');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.\/-]*$/.test(model)) throw Error('ID model tidak valid.');
  const url = address(port);
  const temp = mkdtempSync(join(tmpdir(), 'teohe-'));
  const settings = join(temp, 'agent');
  try {
    mkdirSync(settings);
    const models = {
      providers: {
        'teohe-local': {
          baseUrl: url,
          api: 'openai-completions',
          apiKey: 'offline-test',
          models: [{ id: model, contextWindow: 4096, maxTokens: 256, reasoning: false }],
        },
      },
    };
    writeFileSync(join(settings, 'models.json'), JSON.stringify(models));
    writeFileSync(
      join(settings, 'settings.json'),
      JSON.stringify({ retry: { enabled: false }, compaction: { enabled: false } }),
    );
    writeFileSync(
      join(settings, 'sol-pi.json'),
      JSON.stringify({ version: 1, observationPack: true }),
    );
    const env: NodeJS.ProcessEnv = {
      PI_CODING_AGENT_DIR: settings,
      PI_OFFLINE: '1',
      NO_PROXY: 'localhost,127.0.0.1',
      HOME: temp,
      USERPROFILE: temp,
      TMP: temp,
      TEMP: temp,
      TMPDIR: temp,
    };
    for (const [k, v] of Object.entries(process.env))
      if (/^(path|systemroot|windir|comspec|pathext|lang|localappdata)$/i.test(k)) env[k] = v;
    const args = [
      cli,
      '--print',
      '--mode',
      'json',
      '--offline',
      '--no-approve',
      '--no-session',
      '--no-context-files',
      '--no-extensions',
      '--no-builtin-tools',
      '--no-mcp',
      '--no-themes',
      '--no-prompt-templates',
      '--no-skills',
      '--provider',
      'teohe-local',
      '--model',
      model,
      '--thinking',
      'off',
      '--system-prompt',
      'You are evaluating a small code fix. Follow the user format. Return only your final answer.',
    ];
    if (arm !== 'pi') args.push('--extension', extension);
    args.push(prompt);
    if (deadlineMs < 1) throw Error('Batas waktu habis.');
    const started = performance.now();
    const child = spawn(process.execPath, args, {
      cwd: temp,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '',
      stderr = '',
      timeout = false;
    child.stdout.setEncoding('utf8').on('data', (t) => {
      stdout += t;
    });
    child.stderr.setEncoding('utf8').on('data', (t) => {
      stderr += t;
    });
    const timer = setTimeout(() => {
      timeout = true;
      child.kill();
    }, deadlineMs);
    const abort = () => {
      child.kill();
    };
    signal?.addEventListener('abort', abort, { once: true });
    let code: number | null;
    try {
      [code] = await once(child, 'close');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
    signal?.throwIfAborted();
    if (timeout) throw Error('Pi timeout.');
    if (code !== 0 || /failed to load|error loading extension|failed to import/i.test(stderr))
      throw Error('Pi gagal. ' + stderr.slice(-750));
    const events: PiEvent[] = stdout
      .trim()
      .split(/\r?\n/)
      .filter((l) => l.startsWith('{'))
      .map((l) => JSON.parse(l));
    const messages = events
      .filter((e) => e.type === 'message_end' && e.message?.role === 'assistant')
      .flatMap((e) => (e.message ? [e.message] : []));
    const last = messages.at(-1);
    if (!last || last.stopReason === 'error' || last.stopReason === 'aborted')
      throw Error(
        'Tidak ada jawaban valid dari Pi. ' +
          (last?.errorMessage || stderr || 'Periksa model.').slice(-550),
      );
    const answer = last.content
      .filter((p) => p.type === 'text')
      .map((p) => p.text)
      .join('\n')
      .trim();
    return {
      answer,
      ms: Math.round(performance.now() - started),
      messages: messages.length,
      tokens: messages.every((m) => (m.usage?.totalTokens ?? 0) > 0)
        ? messages.reduce((n, m) => n + (m.usage?.totalTokens ?? 0), 0)
        : null,
    };
  } finally {
    rmSync(temp, { force: true, recursive: true });
  }
}
// Test double for the network protocol only. Never used by the live command.
export async function smoke() {
  const calls: string[][] = [];
  const server = createServer(async (req, res) => {
    if (req.url !== '/v1/chat/completions') {
      res.writeHead(404);
      res.end();
      return;
    }
    let payload = '';
    for await (const part of req) payload += part;
    const data = JSON.parse(payload);
    calls.push(
      (data.tools || []).map(
        (t: {
          function: {
            name: string;
          };
        }) => t.function.name,
      ),
    );
    const mk = (delta: object, stop: string | null) => ({
      id: 'offline-demo',
      object: 'chat.completion.chunk',
      created: 1,
      model: 'fixture',
      choices: [{ index: 0, delta, finish_reason: stop }],
    });
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (const item of [mk({ role: 'assistant', content: 'PROTOCOL_OK' }, null), mk({}, 'stop')])
      res.write('data: ' + JSON.stringify(item) + '\n\n');
    res.end('data: [DONE]\n\n');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw Error('No port');
    for (const arm of arms) {
      const n = calls.length;
      const reply = await requestPi(arm, addr.port, 'fixture', 'Check protocol only.', 30000);
      const tools = calls.at(-1) ?? [];
      if (
        reply.answer !== 'PROTOCOL_OK' ||
        n + 1 !== calls.length ||
        tools.includes('obs_recall') !== (arm !== 'pi') ||
        tools.some((t) => t !== 'obs_recall')
      )
        throw Error('Gagal memeriksa tools ' + arm + ': ' + JSON.stringify(tools));
      console.log(arm, 'OK | advertised tools:', JSON.stringify(tools));
    }
    console.log('PASS | SYNTHETIC HTTP | no model inference or performance measurement');
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
