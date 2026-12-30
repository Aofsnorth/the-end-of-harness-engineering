import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compare } from '../src/confirmation/compare.mts';
import { readConfirmation, verifyConfirmation } from '../src/confirmation/study.mts';
import { confirmationReport } from '../src/confirmation/report.mts';
import { protocol } from '../src/confirmation/protocol.mts';
import { stats } from '../src/statistics.mts';
import { sha } from '../src/manifest.mts';

const file = 'data/raw/confirm-lfm3.jsonl';
test('real confirmation binds the frozen design and reproduces the paired counts', async () => {
  const locked = readFileSync('data/confirmation-plan.json', 'utf8').replaceAll('\r\n', '\n');
  assert.equal(sha(locked), 'c7db9623feece3ef35921cfd348cae7dc67fcdcc4340027e74ab2583037294a6');
  assert.deepEqual(protocol(), JSON.parse(locked));
  const { rows } = await readConfirmation(file);
  const result = compare(rows);
  const summary = stats(rows);
  assert.deepEqual(result, compare([...rows].reverse()));
  assert.throws(() => compare(rows.slice(1)), /pairs/);
  assert.equal(rows.length, 36);
  assert.ok(rows.every((r) => r.result.calls <= 4 && (r.result.tokens ?? 0) <= 16384));
  const total = (arm: string) => rows.filter((r) => r.arm === arm && r.result.pass).length;
  for (const [comparison, arm] of [
    [result.vsPi, 'pi'],
    [result.vsRetry, 'retry4Plain'],
  ] as const) {
    assert.equal(comparison.wins + comparison.losses + comparison.ties, 12);
    assert.equal(comparison.wins - comparison.losses, total('teohe3Plain') - total(arm));
  }
  const { text, slide } = confirmationReport(result, summary);
  assert.ok(text.includes('Menang') && text.includes('Seri') && text.includes('Kalah'));
  for (const arm of ['pi', 'retry4Plain', 'teohe3Plain'])
    assert.ok(slide.includes(total(arm) + '/12'));
});

test('tampered plan, missing rows, reordered trials and altered outcomes are rejected', async () => {
  const [first, ...rows] = readFileSync(file, 'utf8').trimEnd().split(/\r?\n/);
  const header = JSON.parse(first);
  header.limits.calls = 5;
  await assert.rejects(
    verifyConfirmation([JSON.stringify(header), ...rows].join('\n')),
    /manifest/,
  );
  await assert.rejects(verifyConfirmation([first, ...rows.slice(1)].join('\n')), /trial count/);
  await assert.rejects(verifyConfirmation([first, rows[1], rows[0], ...rows.slice(2)].join('\n')));
  const trial = JSON.parse(rows[0]);
  trial.result.pass = !trial.result.pass;
  await assert.rejects(
    verifyConfirmation([first, JSON.stringify(trial), ...rows.slice(1)].join('\n')),
    /mismatch/,
  );
});
