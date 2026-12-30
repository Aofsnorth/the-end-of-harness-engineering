import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { frozen, path } from '../src/fresh/protocol.mts';
import { diagnosticsHash } from '../src/fresh/diagnostics.mts';
import { readFresh } from '../src/fresh/study.mts';
import { fileHash } from '../src/manifest.mts';

// Validate both complete runs before copying any raw traces to the submission inventory.
const keys = Object.keys(frozen().profiles);
const ids = process.argv.slice(2);
if (ids.length !== keys.length || ids.some((id) => !/^[a-z0-9-]{1,60}$/.test(id)))
  throw Error('archive-fresh.mts <lfm3-run-id> <nanbeige-run-id>');
const root = 'data/fresh';
const catalog = root + '/index.json';
const files: [string, string][] = [];
const logs: Record<string, string> = {};
const diagnostics = diagnosticsHash();
for (const [i, key] of keys.entries()) {
  const source = 'logs/' + ids[i] + '.jsonl';
  const dest = root + '/' + key + '.jsonl';
  const run = await readFresh(source);
  if (run.key !== key) throw Error('Unexpected model order');
  if (
    /users[\\/]|(?:authorization|api[_-]?key|password)\s*[=:"]|bearer |\bsk-[a-z0-9]{16,}/i.test(
      readFileSync(source, 'utf8'),
    )
  )
    throw Error('Inspect sensitive record');
  logs[key] = run.checksum;
  files.push([source, dest], [source + '.sha256', dest + '.sha256']);
}
if (existsSync(catalog) || files.some(([, dest]) => existsSync(dest)))
  throw Error('Already archived');
mkdirSync(root, { recursive: true });
for (const [src, dest] of files) copyFileSync(src, dest, constants.COPYFILE_EXCL);
const index = { plan: fileHash(path), diagnostics, logs };
writeFileSync(catalog, JSON.stringify(index, null, 2) + '\n', { flag: 'wx' });
console.log(index);
