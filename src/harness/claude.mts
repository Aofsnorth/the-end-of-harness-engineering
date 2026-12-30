import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { record } from '../bridge.mts';

type Invocation = {
  port: number;
  model: string;
  prompt: string;
  cwd: string;
  signal: AbortSignal;
};

const system =
  'You are evaluating a small code fix. Follow the user format. Return only your final answer.';

function isolatedEnv(cwd: string, port: number): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (/^(path|systemroot|windir|comspec|pathext|lang)$/i.test(name)) env[name] = value;
  }
  return {
    ...env,
    HOME: cwd,
    USERPROFILE: cwd,
    APPDATA: cwd,
    LOCALAPPDATA: cwd,
    TMP: cwd,
    TEMP: cwd,
    CLAUDE_CONFIG_DIR: join(cwd, 'settings'),
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
    ANTHROPIC_API_KEY: 'teohe-local-only',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS: '1',
    CLAUDE_CODE_ATTRIBUTION_HEADER: '0',
    CLAUDE_CODE_DISABLE_THINKING: '1',
    MAX_THINKING_TOKENS: '0',
    CLAUDE_CODE_MAX_OUTPUT_TOKENS: '96',
    DISABLE_PROMPT_CACHING: '1',
    DISABLE_AUTOUPDATER: '1',
    DISABLE_TELEMETRY: '1',
    DISABLE_ERROR_REPORTING: '1',
    NO_PROXY: '127.0.0.1',
    HTTPS_PROXY: 'http://127.0.0.1:1',
    HTTP_PROXY: 'http://127.0.0.1:1',
  };
}

function invoke(args: string[], cwd: string, port: number, input: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const binary =
    process.env.TEOHE_CLAUDE_EXE || (process.platform === 'win32' ? 'claude.exe' : 'claude');
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      binary,
      args,
      { cwd, windowsHide: true, signal, env: isolatedEnv(cwd, port), maxBuffer: 262144 },
      (err, stdout) => {
        if (err) reject(signal.reason ?? Error('Claude Code failed'));
        else resolve(stdout.trim());
      },
    );
    child.stdin?.on('error', () => reject(Error('Claude Code input failed')));
    child.stdin?.end(input);
  });
}

export async function claudeVersion(): Promise<string> {
  const cwd = await mkdtemp(join(tmpdir(), 'teohe-claude-version-'));
  try {
    return await invoke(['--version'], cwd, 1, '', AbortSignal.timeout(10000));
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export async function claude({ port, model, prompt, cwd, signal }: Invocation): Promise<string> {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid loopback port');
  const args = [
    '-p',
    '--bare',
    '--no-session-persistence',
    '--disable-slash-commands',
    '--strict-mcp-config',
    '--tools',
    '',
    '--max-turns',
    '1',
    '--model',
    model,
    '--output-format',
    'json',
    '--setting-sources',
    '',
    '--append-system-prompt',
    system,
  ];
  const raw: unknown = JSON.parse(await invoke(args, cwd, port, prompt, signal));
  if (
    !record(raw) ||
    raw.type !== 'result' ||
    raw.subtype !== 'success' ||
    raw.is_error !== false ||
    raw.num_turns !== 1 ||
    typeof raw.result !== 'string'
  )
    throw Error('Invalid Claude Code response');
  return raw.result.trim();
}
