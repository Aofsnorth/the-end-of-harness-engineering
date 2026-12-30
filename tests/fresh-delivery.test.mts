import test from 'node:test';
import assert from 'node:assert/strict';
import { delivered, deliveries, deliveryChart, scenarios } from '../src/fresh/delivery.mts';
import { labels } from '../src/fresh/report.mts';
import { explainFresh } from '../src/fresh/explain.mts';
import { readFresh } from '../src/fresh/study.mts';

test('delivery requires a successful verdict and both inclusive resource caps', () => {
  const attempt = { pass: true, error: null, ms: 10000, input: 500, output: 12 };
  const short = scenarios[0];
  assert.ok(delivered(attempt, short));
  for (const difference of [
    { pass: false },
    { ms: 10001 },
    { input: 501 },
    { output: 13 },
    { error: 'timeout' },
    { input: null },
    { output: null },
  ])
    assert.equal(delivered({ ...attempt, ...difference }, short), false);
  assert.ok(delivered({ ...attempt, input: 0, output: 0 }, short));
});

test('all three delivery panels reconcile to actual paired outcomes for both profiles', async () => {
  const series: Record<string, ReturnType<typeof deliveries>> = {};
  for (const key of ['lfm3', 'nanbeige']) {
    const { rows } = await readFresh('data/fresh/' + key + '.jsonl');
    const panels = deliveries(rows);
    const task = rows[0].task;
    const explanation = explainFresh(rows, task);
    assert.equal(explanation.match(/penilaian akhir/g)?.length, 6);
    assert.match(explanation, /Pemeriksaan awal v5/);
    assert.throws(() => explainFresh(rows.slice(1), task), /Unpaired/);
    assert.throws(() => explainFresh(rows, 'unknown'), /Pilih/);
    series[key] = panels;
    for (const [i, full] of panels[2].counts.entries()) {
      assert.ok(panels[0].counts[i].within <= panels[1].counts[i].within);
      assert.ok(panels[1].counts[i].within <= full.within);
      assert.equal(full.within, rows.filter((r) => r.arm === full.arm && r.result.pass).length);
    }
  }
  const html = deliveryChart(series, labels);
  assert.equal(html.match(/class="delivered"/g)?.length, 36);
  assert.equal(html.match(/ checked/g)?.length, 1);
  assert.match(html, /Nanbeige/);
  assert.doesNotMatch(html, /\bNaN\b|undefined|<script/i);
  const widths = [...html.matchAll(/style="width:([0-9.]+)%"/g)];
  assert.equal(widths.length, 36);
  assert.ok(widths.every(([, width]) => Number(width) >= 0 && Number(width) <= 100));
});
