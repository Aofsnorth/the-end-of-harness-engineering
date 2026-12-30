// Rebuild checksums after corrupting copies in memory. Never write synthetic logs.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { sha } from '../src/manifest.mts';
import { logName, verify } from '../src/v7/study.mts';

const [id, ...extra] = process.argv.slice(2);
if (extra.length || !id) throw Error('Expected one V7 run ID');
const path = logName(id);
const original = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const digest = readFileSync(path + '.sha256', 'utf8').trim();
assert.equal(sha(original), digest);
const result = await verify(original, id);
assert.equal(result.errors, 0);
assert(result.calls > 0);

type RecordList = ReturnType<typeof parse>;
function parse() {
  return original
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
}
async function reject(edit: (entries: RecordList) => void, expected: RegExp) {
  const records = parse();
  edit(records);
  const text = records.map((r) => JSON.stringify(r) + '\n').join('');
  const replacement = sha(text);
  assert.notEqual(replacement, digest);
  // A matching checksum alone cannot reject this copy. Require semantic rejection.
  await assert.rejects(verify(text, id), expected);
}
await reject((rows) => rows.splice(1, 1), /incomplete run/);
await reject((rows) => {
  rows[0].identity = sha('different profile');
}, /identity/);
await reject((rows) => {
  rows[1].result.pass = !rows[1].result.pass;
}, /Invalid replay slot/);
await reject((rows) => {
  rows[1].events.push(rows[1].events[0]);
}, /[Ee]vent|[Tt]race/);
await reject((rows) => {
  const decision = rows.at(-1).decision;
  decision.accepted = !decision.accepted;
}, /Changed policy/);
assert.equal(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'), original);
console.log('V7 integrity check passed. Original replayed, five corrupt copies rejected.', id);
