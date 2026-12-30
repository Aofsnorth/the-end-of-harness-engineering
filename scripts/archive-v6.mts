import { constants, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileHash } from '../src/manifest.mts';
import { frozen, path } from '../src/v6/protocol.mts';
import { readV6 } from '../src/v6/study.mts';
import { integrationHash } from '../src/v6/integration.mts';

const keys = Object.keys(frozen().profiles);
const ids = process.argv.slice(2);
if (ids.length !== keys.length || ids.some((id) => !/^[a-z0-9-]{1,60}$/.test(id)))
  throw Error('archive-v6.mts <lfm3-run-id> <nanbeige-run-id>');
const files: [string, string][] = [];
const index = 'data/v6/index.json';
const logs: Record<string, string> = {};
const integration = integrationHash();
for (const [i, key] of keys.entries()) {
  const file = 'logs/' + ids[i] + '.jsonl';
  const dest = 'data/v6/' + key + '.jsonl';
  const run = await readV6(file);
  if (run.key !== key || run.phase !== 'exploratory') throw Error('Unplanned profile');
  if (
    /users[\\/]|(?:authorization|api[_-]?key|password)\s*[=:"]|bearer |\bsk-[a-z0-9]{16,}/i.test(
      readFileSync(file, 'utf8'),
    )
  )
    throw Error('Review sensitive record');
  logs[key] = run.checksum;
  files.push([file, dest], [file + '.sha256', dest + '.sha256']);
}
if (existsSync(index) || files.some(([, dest]) => existsSync(dest)))
  throw Error('Already archived');
for (const [file, dest] of files) copyFileSync(file, dest, constants.COPYFILE_EXCL);
const record = { plan: fileHash(path), integration, logs };
writeFileSync(index, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
console.log(record);
