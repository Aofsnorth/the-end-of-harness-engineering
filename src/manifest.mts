import { createHash } from 'node:crypto';
import { readFileSync, globSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { cpus, platform, release, totalmem } from 'node:os';
import { paths } from '../pi.mts';
import { defaults } from './budget.mts';
import { record } from './bridge.mts';
import { schedule, type Design } from './design.mts';

export const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
export const fileHash = (name: string) => sha(readFileSync(name, 'utf8').replaceAll('\r\n', '\n'));
const protectedSources = [
  'src/problems.mts',
  'src/evaluator.mts',
  'src/sandbox.mts',
  'src/budget.mts',
  'package-lock.json',
];
export function evaluatorHash() {
  return sha(protectedSources.map(fileHash).join(''));
}

function command(cmd: string, args: string[]) {
  return execFileSync(cmd, args, { encoding: 'utf8', windowsHide: true, timeout: 10000 }).trim();
}
export function makeManifest(engine: Record<string, unknown>, design: Design) {
  return { ...baseManifest(engine), design, order: schedule(design) };
}

// A release ZIP extracted inside a different checkout must never claim the enclosing HEAD.
export function checkoutInfo(root: string) {
  if (!existsSync(resolve(root, '.git'))) return { head: null, dirty: null };
  return {
    head: command('git', ['-C', root, 'rev-parse', 'HEAD']),
    dirty: !!command('git', ['-C', root, 'status', '--porcelain']),
  };
}
export function requireProbe(engine: Record<string, unknown>) {
  if (!record(engine.probe) || engine.probe.valid !== true || engine.probe.execution !== false)
    throw Error('Unexpected runtime probe');
}
export function baseManifest(engine: Record<string, unknown>) {
  requireProbe(engine);
  const { cli, extension, version } = paths();
  const sol = command('git', ['-C', dirname(extension), 'rev-parse', 'HEAD']);
  if (
    sol !== '9f549646f846df9a8c51980eaf0a399c31bc58d2' ||
    version !== '1.12.0' ||
    command('git', ['-C', dirname(extension), 'status', '--porcelain']) ||
    existsSync(resolve(dirname(extension), '../../node_modules'))
  )
    throw Error('Unexpected or dirty Pi / SoL-Pi installation');
  const names = globSync([
    '*.mts',
    'src/**/*.mts',
    'live/*.py',
    'live/*.txt',
    'pixi.lock',
    'pixi.toml',
    'package-lock.json',
    'tsconfig.json',
  ])
    .map((n) => n.replaceAll('\\', '/'))
    .sort();
  const sources = Object.fromEntries(names.map((name) => [name, fileHash(name)]));
  return {
    schema: 'TEOHE-2',
    source: 'local-inference',
    phase: 'development',
    release: '0.2.0',
    start: new Date().toISOString(),
    limits: defaults,
    engine,
    policy: {
      thinking: 'off requested',
      pack: 'all except pi and *Plain',
      packTriggers: 0,
      toolsExecuted: 0,
      network: 'loopback',
      normalization: 'cwd to /workspace, text parts flattened, generation settings fixed by server',
      money: null,
      energy: null,
    },
    pi: { version, bundle: sha(readFileSync(cli)), sol },
    git: {
      version: command('git', ['--version']),
      ...checkoutInfo(process.cwd()),
    },
    environment: {
      node: process.version,
      os: platform(),
      release: release(),
      cpu: cpus()[0].model,
      ramBytes: totalmem(),
      gpu: command('nvidia-smi', [
        '--query-gpu=driver_version,memory.total,memory.free',
        '--format=csv,noheader',
      ]),
    },
    sources,
    evaluator: evaluatorHash(),
  };
}
