import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { explain } from '../src/v6/explain.mts';
import { v6Report } from '../src/v6/report.mts';
import { readV6, verify } from '../src/v6/study.mts';
import type { V6Row } from '../src/v6/trial.mts';

const file = 'data/v6/lfm3.jsonl';
const lines = readFileSync(file, 'utf8').trimEnd().split(/\r?\n/);
const raw = () => lines.map((s) => JSON.parse(s));
const replay = (items: unknown[]) => verify(items.map((r) => JSON.stringify(r)).join('\n') + '\n');

test('V6 report replays all planned slots and checks every final answer independently', async () => {
  const { studies, ledger, overview, text, slide } = await v6Report();
  assert.equal(studies.length, 2);
  assert.equal(ledger.length, 112);
  assert.match(overview, /id="v6-chargedMsPerPass"/);
  assert.match(slide, /TEOHE v6/);
  for (const study of studies) {
    assert.ok(text.includes(study.checksum));
    const { results, groups } = study.integration;
    assert.equal(results.length, 56);
    assert.equal(new Set(results.map((r) => r.arm + '/' + r.task)).size, 56);
    assert.ok(
      results.every((r) => (r.pass ? r.tests === 8 && r.reason === null : r.reason !== null)),
    );
    for (const check of groups) {
      const original = study.groups.find((g) => g.arm === check.arm);
      assert.equal(check.both + check.dropped.length, original?.passed);
      assert.equal(check.both + check.diagnosticOnly.length, check.py + check.js);
    }
  }
});

test('V6 explanation requires exactly one row per method and task', () => {
  const rows: V6Row[] = raw().slice(1);
  const id = rows[0].task;
  assert.match(explain(rows, id), /TEOHE v6/);
  assert.throws(() => explain(rows.slice(1), id), /Incomplete/);
  assert.throws(() => explain([...rows, rows[0]], id), /Incomplete/);
});

test('V6 validates the plan, calibration and complete randomized schedule', async () => {
  const plan = raw();
  plan[0].plan = 'changed';
  await assert.rejects(replay(plan), /Invalid V6 manifest/);
  const altered = raw();
  altered[0].setup.policy.selected = 'changed';
  await assert.rejects(replay(altered), /Changed calibration/);
  await assert.rejects(replay(raw().slice(0, -1)), /Incomplete V6 schedule/);
  const shuffled = raw();
  [shuffled[1], shuffled[2]] = [shuffled[2], shuffled[1]];
  await assert.rejects(replay(shuffled), /mismatch/);
});

test('V6 recomputes both public checks and the final verdict on replay', async () => {
  const changed = raw();
  const rows: V6Row[] = changed.slice(1);
  const check = rows.flatMap((row) => row.events).find((e) => e.kind === 'check');
  assert.ok(check);
  const data = check.data as { rejected: boolean };
  data.rejected = !data.rejected;
  await assert.rejects(replay(changed), /Trace mismatch: check/);
  const forged = raw();
  const row: V6Row = forged[1];
  row.result.pass = !row.result.pass;
  row.events[row.events.length - 1].data = row.result;
  await assert.rejects(replay(forged), /Trace mismatch: score/);
});

test('V6 rejects a stale checksum before parsing any record', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'teohe-v6-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'changed.jsonl');
  writeFileSync(path, lines.join('\n') + '\n\n');
  writeFileSync(path + '.sha256', readFileSync(file + '.sha256'));
  await assert.rejects(readV6(path), /checksum mismatch/);
});
