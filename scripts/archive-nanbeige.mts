import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { supplementalStudy } from '../src/supplement/compare.mts';
import { fileHash } from '../src/manifest.mts';
import { planPath } from '../src/supplement/plan.mts';

const folder = 'data/supplement/';
const names = ['nanbeige-pi.jsonl', 'nanbeige.jsonl'];
const files = names.flatMap((n) => [n, n + '.sha256']);
if ([...files, 'index.json'].some((n) => existsSync(folder + n)))
  throw Error('Archive already exists');
const study = await supplementalStudy('logs/nanbeige');
for (const name of names) {
  const source = readFileSync('logs/' + name, 'utf8');
  if (
    /users[\\/]|(?:authorization|api[_-]?key|password)\s*[=:"]|bearer |\bsk-[a-z0-9]{16,}/i.test(
      source,
    )
  )
    throw Error('Inspect sensitive record');
}
mkdirSync(folder, { recursive: true });
for (const name of files) copyFileSync('logs/' + name, folder + name, constants.COPYFILE_EXCL);
const summary = { plan: fileHash(planPath), checksums: study.checksums };
writeFileSync(folder + 'index.json', JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
console.log(summary);
