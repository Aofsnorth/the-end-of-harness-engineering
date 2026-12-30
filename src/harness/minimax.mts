import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { Runner } from './transport.mts';

const exec = promisify(execFile);
const cli = resolve('.local/harness-minimax/node_modules/@minimax-ai/code/cli.js');

export async function minimaxVersion(): Promise<string> {
  const manifest = JSON.parse(readFileSync(join(dirname(cli), 'package.json'), 'utf8'));
  if (manifest.name !== '@minimax-ai/code' || manifest.version !== '0.8.5')
    throw Error('Expected @minimax-ai/code@0.8.5');
  return manifest.version;
}

function isolatedEnvironment(cwd: string) {
  const root = process.env.SystemRoot;
  if (!root) throw Error('MiniMax Code adapter requires Windows');
  return {
    SystemRoot: root,
    PATH: [dirname(process.execPath), join(root, 'System32')].join(';'),
    HOME: cwd,
    USERPROFILE: cwd,
    APPDATA: cwd,
    LOCALAPPDATA: cwd,
    TEMP: cwd,
    TMP: cwd,
    MINIMAX_DATA_DIR: cwd,
    MCODE_DISABLE_TELEMETRY: '1',
    MCODE_DISABLE_UPDATE_CHECK: '1',
    DO_NOT_TRACK: '1',
    CI: 'true',
    NO_COLOR: '1',
    HTTP_PROXY: 'http://127.0.0.1:1',
    HTTPS_PROXY: 'http://127.0.0.1:1',
    NODE_USE_ENV_PROXY: '1',
    NO_PROXY: '127.0.0.1,localhost',
  };
}

export const minimax: Runner = async ({ port, model, prompt, cwd, signal }) => {
  signal.throwIfAborted();
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid loopback port');
  await minimaxVersion();
  const route = 'custom_provider:teohe/' + model;
  const output = join(cwd, 'last-message.txt');
  const config = {
    defaultModel: route,
    dataContribution: { enabled: false },
    telemetry: { enabled: false, metrics: false, diagnostics: false },
    memory: { enabled: false, v2_enabled: false },
    custom_provider: {
      teohe: {
        name: 'teohe',
        enabled: true,
        kind: 'custom',
        api: 'openai-completions',
        options: {
          apiKey: 'local-only',
          baseURL: 'http://127.0.0.1:' + port + '/v1',
          authMode: 'api-key',
        },
        models: { [model]: { limit: { context: 4096, output: 96 }, reasoning: false } },
      },
    },
  };
  writeFileSync(join(cwd, 'config.yaml'), JSON.stringify(config), { flag: 'wx' });
  // Lightweight mode removes tool schemas and supplies its own native system reminder.
  await exec(
    process.execPath,
    [
      cli,
      'exec',
      '--no-ptc',
      '--model',
      route,
      '--mode',
      'lightweight',
      '--advisor',
      'off',
      '--output-last-message',
      output,
      prompt,
    ],
    { cwd, env: isolatedEnvironment(cwd), signal, windowsHide: true, timeout: 180000 },
  );
  return readFileSync(output, 'utf8').trim();
};
