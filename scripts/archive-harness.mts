import { constants, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readHarness } from '../src/harness/study.mts';
import { fileHash } from '../src/manifest.mts';
import { matrixPath } from '../src/harness/matrix.mts';

const source = 'logs/cli-nanbeige.jsonl';
const dest = 'data/supplement/cli-nanbeige.jsonl';
const manifest = 'data/supplement/harness.json';
await readHarness(source);
if ([dest, dest + '.sha256', manifest].some(existsSync)) throw Error('Already archived');
if (
  /users[\\/]|(?:authorization|api[_-]?key|password)\s*[=:"]|bearer |\bsk-[a-z0-9]{16,}/i.test(
    readFileSync(source, 'utf8'),
  )
)
  throw Error('Inspect sensitive record');
for (const suffix of ['', '.sha256'])
  copyFileSync(source + suffix, dest + suffix, constants.COPYFILE_EXCL);
const hashes = { plan: fileHash(matrixPath), log: fileHash(dest) };
writeFileSync(manifest, JSON.stringify(hashes, null, 2) + '\n', { flag: 'wx' });
console.log(hashes);
