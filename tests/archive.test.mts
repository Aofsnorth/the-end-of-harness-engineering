import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readArchive, verifyArchive } from '../src/study.mts';
import { stats } from '../src/statistics.mts';
import { checkoutInfo, sha } from '../src/manifest.mts';

test('a source snapshot never inherits the Git identity of its parent', () => {
  assert.deepEqual(checkoutInfo('tests'), { head: null, dirty: null });
});

const pilot = 'data/raw/pilot-lfm3.jsonl';
test('the actual pilot replays offline with identical aggregate numbers', async () => {
  const first = await readArchive(pilot);
  assert.equal(first.rows.length, 36);
  const repeat = await readArchive(pilot);
  assert.deepEqual(stats(first.rows), stats(repeat.rows));
  const aggregate = stats(first.rows);
  assert.equal(aggregate.byArm.find((x) => x.arm === 'teohe')?.msPerPass, null);
  assert.ok(aggregate.paired.every((x) => x.ci === null));
});
test('reject a missing file, damaged bytes, changed schema, misordered events or forged score', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'teohe-regression-'));
  const path = join(dir, 'copy.jsonl');
  try {
    await assert.rejects(readArchive(path), /ENOENT/);
    const archive = readFileSync(pilot, 'utf8');
    writeFileSync(path, archive + ' ');
    writeFileSync(path + '.sha256', sha(archive));
    await assert.rejects(readArchive(path), /checksum/);
    const lines = archive.trim().split('\n');
    await assert.rejects(verifyArchive(archive.replace('TEOHE-2', 'TEOHE-9')), /Unknown archive/);
    const settings = JSON.parse(lines[0]);
    settings.engine.probe.valid = false;
    await assert.rejects(
      verifyArchive([JSON.stringify(settings), ...lines.slice(1)].join('\n')),
      /Unexpected runtime/,
    );
    await assert.rejects(verifyArchive(lines.slice(0, -1).join('\n')), /trial count/);
    const row = JSON.parse(lines[1]);
    row.result.pass = !row.result.pass;
    lines[1] = JSON.stringify(row);
    const forged = lines.join('\n');
    writeFileSync(path, forged);
    writeFileSync(path + '.sha256', sha(forged));
    await assert.rejects(readArchive(path), /replay/);
    row.events.reverse();
    lines[1] = JSON.stringify(row);
    await assert.rejects(verifyArchive(lines.join('\n')), /order/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
