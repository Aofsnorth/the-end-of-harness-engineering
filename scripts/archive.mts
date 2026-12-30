import { constants, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readArchive } from '../src/study.mts';
import { readLearning } from '../src/learning.mts';
import { replay } from '../src/quix/archive.mts';
import { sha } from '../src/manifest.mts';
import { readBatch } from '../src/batch.mts';
import { readConfirmation } from '../src/confirmation/study.mts';
import { readTransfer } from '../src/transfer/study.mts';
import { primary } from '../src/transfer/protocol.mts';
const [name, kind, title, note] = process.argv.slice(2);
if (
  !/^[a-z0-9-]+$/.test(name) ||
  !['pilot', 'quix', 'learn', 'batch', 'confirmation', 'transfer'].includes(kind) ||
  !title ||
  !note
)
  throw Error('archive <name> pilot|learn|quix|batch|confirmation|transfer <title> <note>');
const from = 'logs/' + name + '.jsonl',
  to = 'data/raw/' + name + '.jsonl';
if (kind === 'learn') await readLearning(from);
else if (kind === 'transfer') {
  const { key } = await readTransfer(from);
  if (!primary.includes(key) || name !== 'transfer-' + key)
    throw Error('Keep exploratory or replication data outside the primary transfer catalog');
} else if (kind === 'confirmation') await readConfirmation(from);
else if (kind === 'batch') readBatch(from);
else if (kind === 'quix') await replay(from);
else await readArchive(from);
const source = readFileSync(from, 'utf8');
if (
  /users[\\/]|(?:authorization|api[_-]?key|password)\s*[=:"]|bearer |\bsk-[a-z0-9]{16,}/i.test(
    source,
  )
)
  throw Error('Inspect sensitive record');
const file = 'data/index.json';
const entries: unknown = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
if (!Array.isArray(entries) || entries.some((item) => item.name === name))
  throw Error('Invalid catalog or duplicate run');
for (const suffix of ['', '.sha256'])
  copyFileSync(from + suffix, to + suffix, constants.COPYFILE_EXCL);
entries.push({ name, kind, title, note, sha256: sha(source) });
writeFileSync(file, JSON.stringify(entries, null, 2) + '\n');
