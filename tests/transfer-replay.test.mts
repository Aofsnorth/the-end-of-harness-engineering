import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frozen, planFile, primary, profileFor } from '../src/transfer/protocol.mts';
import { readTransfer, verify } from '../src/transfer/study.mts';
import { play } from '../src/transfer/trial.mts';
import { analyzeTransfer } from '../src/transfer/stats.mts';
import { transferReport } from '../src/transfer/report.mts';
import { fileHash } from '../src/manifest.mts';
import { explainTask } from '../src/transfer/explain.mts';
import { initialAnswers } from '../src/supplement/initial.mts';

test('frozen plans bind both profiles to one task order and unchanged evaluator', () => {
  assert.equal(
    fileHash(planFile),
    '51625b7a9d00d33f3a461db0d206f6882b66737a756cc9317dec947d37b3b3f7',
  );
  const plan = frozen();
  assert.equal(plan.order.length, 48);
  assert.equal(new Set(plan.order.map((s) => s.task + '/' + s.arm)).size, 48);
  assert.equal(plan.evaluator, '4b3b196cbc5f063d64512c1835cf00483a113edfb4e3baf61cd57b7f09a3396d');
  assert.notEqual(plan.profiles.lfm3.model, plan.profiles['qwen-coder'].model);
  assert.throws(() => profileFor('../lfm3'));
});

test('a service error is counted, cannot be mistaken for success and replays offline', async () => {
  const plan = frozen(),
    profile = profileFor(primary[0]);
  const slot = plan.order.find((s) => s.arm === 'teohe4');
  assert.ok(slot);
  const row = await play(slot, profile, {
    provider: async () => {
      throw Error('synthetic failure');
    },
  });
  assert.equal(row.result.error, 'provider');
  assert.equal(row.result.pass, false);
  assert.equal(row.result.input, null);
  assert.equal(row.result.calls, 1);
  assert.deepEqual(await play(slot, profile, { events: row.events }), row);
});

test('actual transfer trials replay with the same model identities, budgets, paired differences and full table', async () => {
  const data = await Promise.all(
    primary.map(async (key) => {
      const name = 'transfer-' + key,
        path = 'data/raw/' + name + '.jsonl';
      const { model, revision, rows } = await readTransfer(path);
      const summary = analyzeTransfer(rows);
      assert.equal(model, profileFor(key).model);
      assert.equal(revision, profileFor(key).revision);
      assert.deepEqual(analyzeTransfer([...rows].reverse()), summary);
      assert.throws(() => analyzeTransfer(rows.slice(1)), /Incomplete/);
      assert.ok(rows.every((r) => r.result.calls <= 4 && r.result.checks <= 64));
      assert.ok(rows.filter((r) => r.arm === 'searchOnly').every((r) => !r.result.calls));
      const task = rows[0].task;
      const walkthrough = explainTask([...rows].reverse(), task);
      for (const row of rows.filter((r) => r.task === task)) {
        assert.ok(walkthrough.includes('Jawaban akhir ' + JSON.stringify(row.result.answer)));
      }
      assert.match(walkthrough, /Pencarian saja[\s\S]*0 panggilan/);
      assert.throws(() => explainTask(rows.slice(1), task), /Incomplete/);
      assert.throws(() => explainTask(rows, 'unlisted-task'), /Pilih soal/);
      const [retry, format, repair, search] = summary.groups;
      for (const [diff, group] of [
        [summary.vsRetry, retry],
        [summary.vsFormat, format],
        [summary.vsSearch, search],
      ] as const) {
        assert.equal(diff.wins + diff.ties + diff.losses, 12);
        assert.equal(diff.wins - diff.losses, repair.passed - group.passed);
      }
      const initial = initialAnswers(rows);
      assert.equal(initial.measured, 12);
      assert.equal(
        initial.passed,
        rows.filter((r) => r.arm === 'retry4' && r.result.calls === 1 && r.result.pass).length,
      );
      assert.throws(() => initialAnswers(rows.filter((r) => r.task !== task)), /Incomplete/);
      return { key, name, model, revision, initial, ...summary, checksum: fileHash(path) };
    }),
  );
  const report = transferReport(data);
  assert.ok(data.every((d) => report.text.includes(d.model)));
  assert.equal(report.chart.match(/class="track"/g)?.length, 8);
  for (const { groups } of data)
    for (const g of groups) assert.ok(report.chart.includes('>' + g.passed + '/' + g.n + '<'));
  assert.throws(() => transferReport([data[0], data[0]]), /matrix/);
  assert.throws(() => transferReport(data.slice(1)), /matrix/);
});

test('reject substituted weights, missing trial, wrong strategy and forged score', async () => {
  const [header, ...lines] = readFileSync('data/raw/transfer-lfm3.jsonl', 'utf8')
    .trimEnd()
    .split(/\r?\n/);
  const meta = JSON.parse(header);
  meta.engine.files['model.safetensors'] = '1'.repeat(64);
  await assert.rejects(verify([JSON.stringify(meta), ...lines].join('\n')), /metadata/);
  await assert.rejects(verify([header, ...lines.slice(1)].join('\n')), /count/);
  const first = JSON.parse(lines[0]);
  first.result.pass = !first.result.pass;
  await assert.rejects(
    verify([header, JSON.stringify(first), ...lines.slice(1)].join('\n')),
    /mismatch/,
  );
  await assert.rejects(verify([header, lines[1], lines[0], ...lines.slice(2)].join('\n')));
});
