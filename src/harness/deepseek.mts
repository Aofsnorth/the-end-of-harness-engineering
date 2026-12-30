import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { record } from '../bridge.mts';
import type { Runner } from './transport.mts';

const root = resolve('.local/harness-deepseek/node_modules/@deepseek-ai/dsh');
const disabled = [
  'tool-registry-ptc',
  'tool-plugin-manager',
  'tool-bash',
  'tool-pwsh',
  'tool-jobs',
  'tool-fs',
  'tool-fs-search',
  'tool-skill',
  'tool-agent-team',
  'tool-subagent-control',
  'tool-subagent',
  'tool-subagent-fork',
  'tool-todo',
  'tool-goal',
  'tool-web',
  'session-title-llm',
  'agent-instructions',
  'skill-filesystem',
  'llm-deepseek',
  'llm-deepseek-account',
  'plan-mode',
  'mcp-resources',
  'session-log-deepseek',
];

export async function deepseekVersion() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (pkg.name !== '@deepseek-ai/dsh' || pkg.version !== '0.4.0-rc.2')
    throw Error('Unexpected dsh install');
  return String(pkg.version);
}

export const deepseek: Runner = async ({ port, model, cwd, prompt, signal }) => {
  signal.throwIfAborted();
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid loopback port');
  await deepseekVersion();
  const file = join(cwd, 'local.patch.yml');
  const patch = [
    { id: 'agent-default-model', config: { provider: 'loopback', model } },
    {
      id: 'llm-pi-ai',
      config: {
        providers: {
          loopback: {
            apiKeyEnv: 'TEOHE_LOCAL_KEY',
            api: 'openai-completions',
            baseURL: 'http://127.0.0.1:' + port + '/v1',
            // Advertise the checkpoint's native window for DSH's internal reserve.
            // The shared server enforces 4096 (including the 96-token completion).
            models: [{ id: model, contextWindow: 524288, maxTokens: 96, input: ['text'] }],
          },
        },
      },
    },
    {
      id: 'system-prompt',
      config: {
        personaPrefix:
          'You are a coding agent powered by the {{model}} model. You are evaluating a small code fix. Follow the user format. Return only your final answer.',
      },
    },
    { id: 'tool-registry-native', disabled: false },
    ...disabled.map((id) => ({ id, disabled: true })),
  ];
  writeFileSync(file, JSON.stringify(patch), { flag: 'wx' });
  const env = {
    PATH: [
      dirname(process.execPath),
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32'),
    ].join(';'),
    SystemRoot: process.env.SystemRoot,
    USERPROFILE: cwd,
    HOME: cwd,
    APPDATA: cwd,
    LOCALAPPDATA: cwd,
    TEMP: cwd,
    TMP: cwd,
    DSH_HOME: join(cwd, 'dsh'),
    TEOHE_LOCAL_KEY: 'local-only',
    DSH_TELEMETRY_MODE: 'DISABLED',
    DSH_TELEMETRY_DISABLED: '1',
    DSH_PERMISSION_MODE: 'read-only',
    GIT_CONFIG_NOSYSTEM: '1',
    OTEL_SDK_DISABLED: 'true',
    NO_PROXY: '127.0.0.1,localhost',
    HTTP_PROXY: 'http://127.0.0.1:1',
    HTTPS_PROXY: 'http://127.0.0.1:1',
    npm_config_offline: 'true',
    npm_config_ignore_scripts: 'true',
    npm_config_cache: join(cwd, 'cache'),
  };
  const raw = await new Promise<string>((accept, reject) => {
    const proc = execFile(
      process.execPath,
      [join(root, 'lib/bin.js'), '--profile', 'headless', '--patch', file, '--json', '-'],
      { cwd, env, timeout: 180000, signal, windowsHide: true, maxBuffer: 262144 },
      (err, out) => (err ? reject(Error('DSH execution failed')) : accept(out.trim())),
    );
    proc.stdin?.on('error', () => reject(Error('DSH input failed')));
    proc.stdin?.end(prompt);
  });
  const events: unknown[] = raw.split(/\r?\n/).map((line) => JSON.parse(line));
  const final = events.at(-1);
  if (
    !record(final) ||
    final.type !== 'final' ||
    !record(final.reason) ||
    final.reason.kind !== 'completed' ||
    typeof final.text !== 'string' ||
    events.filter((e) => record(e) && e.phase === 'step_start').length !== 1
  )
    throw Error('Unexpected DSH turn');
  return final.text.trim();
};
