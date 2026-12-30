import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { address } from '../../pi.mts';
import { record } from '../bridge.mts';

type Invocation = {
  port: number;
  model: string;
  prompt: string;
  cwd: string;
  signal: AbortSignal;
};

const instruction =
  'You are evaluating a small code fix. Follow the user format. Return only your final answer.';

function isolatedEnv(cwd: string): NodeJS.ProcessEnv {
  return {
    SystemRoot: process.env.SystemRoot,
    PATH: process.env.PATH,
    USERPROFILE: cwd,
    HOME: cwd,
    APPDATA: cwd,
    LOCALAPPDATA: cwd,
    TEMP: cwd,
    TMP: cwd,
    XDG_CONFIG_HOME: join(cwd, 'config'),
    XDG_DATA_HOME: join(cwd, 'data'),
    XDG_STATE_HOME: join(cwd, 'state'),
    XDG_CACHE_HOME: join(cwd, 'cache'),
    OPENCODE_CONFIG: join(cwd, 'opencode.json'),
    OPENCODE_DISABLE_PROJECT_CONFIG: '1',
    OPENCODE_DISABLE_CLAUDE_CODE: '1',
    OPENCODE_DISABLE_EXTERNAL_SKILLS: '1',
    OPENCODE_DISABLE_MODELS_FETCH: '1',
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_DISABLE_SHARE: '1',
    OPENCODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DO_NOT_TRACK: '1',
    OTEL_SDK_DISABLED: 'true',
    GIT_CONFIG_NOSYSTEM: '1',
    LOCAL_TEST_KEY: 'teohe-local-only',
    HTTP_PROXY: 'http://127.0.0.1:1',
    HTTPS_PROXY: 'http://127.0.0.1:1',
    NO_PROXY: '127.0.0.1,localhost',
  };
}

function invoke(args: string[], cwd: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const binary =
    process.env.TEOHE_OPENCODE_EXE ||
    (process.platform === 'win32' && process.env.APPDATA
      ? join(process.env.APPDATA, 'npm/node_modules/@opencode/cli/bin/opencode.exe')
      : 'opencode');
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      binary,
      args,
      { cwd, windowsHide: true, signal, env: isolatedEnv(cwd), maxBuffer: 262144 },
      (err, stdout) => {
        if (err) reject(signal.reason ?? Error('OpenCode failed'));
        else resolve(stdout.trim());
      },
    );
    child.stdin?.on('error', () => reject(Error('OpenCode input failed')));
    child.stdin?.end();
  });
}

export async function opencodeVersion() {
  const cwd = await mkdtemp(join(tmpdir(), 'teohe-opencode-'));
  try {
    return await invoke(['--version'], cwd, AbortSignal.timeout(15000));
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function opencode({ cwd, port, model, prompt, signal }: Invocation) {
  signal.throwIfAborted();
  if (!/^[A-Za-z0-9][A-Za-z0-9_.\/-]*$/.test(model)) throw Error('Invalid local model');
  const policy = join(cwd, 'policy.md');
  const config = {
    instructions: [policy],
    providers: {
      loopback: {
        name: 'Local',
        env: ['LOCAL_TEST_KEY'],
        package: '@opencode/ai/providers/openai-compatible',
        settings: { baseURL: address(port) },
        models: { [model]: { name: model, limit: { context: 4096, output: 96 } } },
      },
    },
    permissions: [{ action: '*', resource: '*', effect: 'deny' }],
  };
  await writeFile(policy, instruction, { flag: 'wx' });
  await writeFile(join(cwd, 'opencode.json'), JSON.stringify(config), { flag: 'wx' });
  const raw = await invoke(
    [
      'run',
      '--standalone',
      '--format',
      'json',
      '--title',
      'TEOHE',
      '--model',
      'loopback/' + model,
      prompt,
    ],
    cwd,
    signal,
  );
  const events: unknown[] = raw.split(/\r?\n/).map((line) => JSON.parse(line));
  const [start, text, finish] = events;
  if (
    events.length !== 3 ||
    !record(start) ||
    start.type !== 'step_start' ||
    !record(text) ||
    text.type !== 'text' ||
    !record(text.part) ||
    typeof text.part.text !== 'string' ||
    !record(finish) ||
    finish.type !== 'step_finish' ||
    !record(finish.part) ||
    (finish.part.reason !== 'stop' && finish.part.reason !== 'length')
  )
    throw Error('Unexpected OpenCode turn');
  return text.part.text.trim();
}
