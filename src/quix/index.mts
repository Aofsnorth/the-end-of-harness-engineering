import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { local, metadata } from '../bridge.mts';
import { pilot } from '../design.mts';
import { baseManifest, sha } from '../manifest.mts';
import { inspect } from '../sandbox.mts';
import { protocol, replay, schema } from './archive.mts';
import { checkSources, restoreSources } from './provenance.mts';
import { sublist } from './sublist.mts';
import { quixTrial } from './trial.mts';

const label = 'QuixBugs | JS suffix-update port | custom development tests | unofficial';

async function recordPort(name: string, port: number, arms: string[]) {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name)) throw new Error('Invalid QuixBugs run name');
  const file = join('logs', `quix-${name}.jsonl`);
  if (existsSync(file) || existsSync(file + '.sha256'))
    throw new Error('QuixBugs run already exists');
  const quix = protocol(arms);
  const manifest = { ...baseManifest(await metadata(port)), schema, quix };
  const provider = local(port);
  mkdirSync('logs', { recursive: true });
  writeFileSync(file, JSON.stringify(manifest) + '\n', { flag: 'wx' });
  for (const id of quix.order) {
    const row = await quixTrial(id, { provider });
    appendFileSync(file, JSON.stringify(row) + '\n');
  }
  writeFileSync(file + '.sha256', sha(readFileSync(file)) + '\n', { flag: 'wx' });
  const rows = await replay(file);
  console.log(label, file, rows);
  if (rows.some((row) => row.error)) process.exitCode = 2;
}

export async function quix(args: string[]) {
  const [command, name, port = '31804', arms = pilot.arms.join(',')] = args;
  if (command === 'fetch' && args.length === 1) {
    console.log(label, await restoreSources());
  } else if (command === 'check' && args.length === 1) {
    const upstream = checkSources();
    const failure = inspect(sublist, sublist.original);
    if (!failure) throw new Error('Expected an initially failing suffix update');
    console.log(label, upstream, 'Expected initial failure:', failure);
  } else if (command === 'replay' && args.length === 2) {
    console.log(label, 'offline replay', await replay(name));
  } else if (command === 'live' && args.length >= 2 && args.length <= 4) {
    await recordPort(name, Number(port), arms.split(','));
  } else {
    throw new Error('quix check | fetch | live <name> [port] [arms] | replay <file>');
  }
}
