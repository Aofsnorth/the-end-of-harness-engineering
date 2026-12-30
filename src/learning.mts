import {
  appendFileSync,
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { engineInfo, local, metadata, record } from './bridge.mts';
import { defaults } from './budget.mts';
import { baseManifest, evaluatorHash, fileHash, sha } from './manifest.mts';
import { execute } from './learning/execute.mts';
import { Journal, same } from './learning/journal.mts';
import { protocol } from './learning/protocol.mts';

const schema = 'TEOHE-learning-1';
const usage =
  'learn live <name> <router|router-full|rl|b3|b4|b4-reverse|all> [port] | learn replay <file.jsonl>';
const hash = /^[a-f0-9]{64}$/;

function validateBindings(sources: unknown) {
  if (
    !record(sources) ||
    !Object.values(sources).every((value) => typeof value === 'string' && hash.test(value))
  ) {
    throw new Error('Invalid source manifest');
  }
  const modules = globSync([
    'src/learning.mts',
    'src/learning/**/*.mts',
    'src/teams/**/*.mts',
    'src/evolution/**/*.mts',
    'src/trace.mts',
    'src/controller.mts',
    'src/contracts.mts',
    'src/bridge.mts',
  ]);
  for (const name of modules) same(sources[name.replaceAll('\\', '/')], fileHash(name), name);
}

/** The live reader never accepts a synthetic capture or invokes a provider. */
export async function readLearning(file: string) {
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  same(readFileSync(`${file}.sha256`, 'utf8').trim(), sha(text), 'checksum');
  const [line, ...rows] = text.trimEnd().split('\n');
  const header: unknown = JSON.parse(line);
  if (
    !record(header) ||
    header.schema !== schema ||
    header.source !== 'local-inference' ||
    header.phase !== 'development' ||
    !record(header.plan) ||
    !record(header.pi) ||
    header.pi.version !== '1.12.0' ||
    header.pi.sol !== '9f549646f846df9a8c51980eaf0a399c31bc58d2' ||
    typeof header.pi.bundle !== 'string' ||
    !hash.test(header.pi.bundle)
  ) {
    throw new Error('Unexpected learning archive');
  }
  const plan = protocol(header.plan.mode);
  same(header.plan, plan, 'protocol');
  same(header.limits, defaults, 'limits');
  same(header.evaluator, evaluatorHash(), 'evaluator');
  validateBindings(header.sources);
  engineInfo(header.engine);
  return execute(new Journal({ rows: rows.map((item): unknown => JSON.parse(item)) }, false), plan);
}

export async function learning(args: string[]) {
  const [command, name, mode, portText = '31804'] = args;
  if (command === 'replay' && args.length === 2) {
    console.log('Offline learning replay OK', await readLearning(name));
    return;
  }
  if (
    command !== 'live' ||
    args.length < 3 ||
    args.length > 4 ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(name) ||
    !/^\d{1,5}$/.test(portText)
  )
    throw new Error(usage);
  const plan = protocol(mode);
  const port = Number(portText);
  const file = join('logs', `${name}.jsonl`);
  const checksum = `${file}.sha256`;
  if (existsSync(file) || existsSync(checksum)) throw new Error('Learning run already exists');
  const manifest = { ...baseManifest(await metadata(port)), schema, plan };
  validateBindings(manifest.sources);
  mkdirSync('logs', { recursive: true });
  writeFileSync(file, `${JSON.stringify(manifest)}\n`, { flag: 'wx' });
  const journal = new Journal(
    {
      provider: local(port),
      append(row) {
        appendFileSync(file, `${JSON.stringify(row)}\n`);
        if (record(row) && typeof row.label === 'string') {
          console.log(row.label, row.calls, 'calls', row.ms, 'ms', row.error ?? '');
        }
      },
    },
    false,
  );
  const result = await execute(journal, plan);
  writeFileSync(checksum, `${sha(readFileSync(file))}\n`, { flag: 'wx' });
  same(await readLearning(file), result, 'final summary');
  console.log('Verified learning archive', file, result);
  if (result.errors) process.exitCode = 2;
}
