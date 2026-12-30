import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readArchive, type Row } from './study.mts';
import { stats } from './statistics.mts';
import { matched } from './matched.mts';
import { readBatch } from './batch.mts';
import { sha } from './manifest.mts';
import { record } from './bridge.mts';
import { readLearning } from './learning.mts';
import { replay as readQuix } from './quix/archive.mts';
import { fmt, table } from './markdown.mts';
import { readConfirmation } from './confirmation/study.mts';
import { compare } from './confirmation/compare.mts';
import { confirmationReport } from './confirmation/report.mts';
import { readTransfer } from './transfer/study.mts';
import { analyzeTransfer } from './transfer/stats.mts';
import { type TransferData, transferReport } from './transfer/report.mts';
import { analyzeSupplement } from './supplement/analysis.mts';
import { initialAnswers } from './supplement/initial.mts';
import { harnessReport } from './harness/report.mts';
import { freshReport } from './fresh/report.mts';
import { v6Report } from './v6/report.mts';
export function narrative(rows: Row[]) {
  const { byArm, paired } = stats(rows);
  const tasks = byArm[0].perTask.map((t) => t.task);
  const delta = paired.find((x) => x.arm === 'teohe' && x.reference === 'retry');
  const evolutions = byArm.filter((v) => v.decisions > 0);
  return [
    'Sebanyak **' +
      rows.length +
      ' percobaan** mencakup ' +
      tasks.length +
      ' tugas dan ' +
      byArm.length +
      ' konfigurasi. Satu percobaan dimulai dari kode yang gagal pada tes pengembangan. Penilai menguji ulang jawaban akhir di lingkungan baru.',
    table(
      ['Jalur', 'Lulus', 'Total', 'Detik total', 'Median (s)', 'p95 (s)', 's/lulus', 'Galat'],
      byArm.map((v) => [
        v.arm,
        v.passed,
        v.attempts,
        fmt(v.totalMs / 1000),
        fmt(v.medianMs / 1000),
        fmt(v.p95Ms / 1000),
        fmt(v.msPerPass === null ? null : v.msPerPass / 1000),
        v.errors,
      ]),
    ),
    '### Keberhasilan menurut tugas',
    table(
      ['Jalur', ...tasks],
      byArm.map((v) => [v.arm, ...v.perTask.map((t) => fmt(t.rate * 100) + '%')]),
    ),
    delta
      ? 'Selisih TEOHE dikurangi kontrol retry adalah **' +
        fmt(delta.quality * 100) +
        ' poin persentase** dan ' +
        fmt(delta.timeMs / 1000) +
        ' detik per tugas. Setiap tugas diberi bobot sama.'
      : 'Perbandingan hanya berlaku untuk konfigurasi yang dijalankan bersama.',
    '### Penggunaan model',
    table(
      ['Jalur', 'Request', 'Input', 'Output', 'Δ alat', 'Token/lulus', 'TTFT (ms)', 'Tok/s'],
      byArm.map((v) => [
        v.arm,
        v.requests,
        v.input ?? 'NA',
        v.output ?? 'NA',
        v.schemaDelta ?? 'NA',
        fmt(v.tokensPerPass),
        fmt(v.ttftMedianMs),
        fmt(v.streamTokensPerSecond),
      ]),
    ),
    'TTFT adalah median waktu sampai token pertama di server. Kecepatan satu aliran dihitung dari token setelah token pertama dan waktu dekode yang sesuai. Δ alat dihitung dengan menghapus skema lalu melakukan tokenisasi ulang. Angka ini sudah termasuk dalam input. Percobaan tugas ini memakai satu aliran.',
    '### Diagnosis',
    table(
      ['Jalur', 'Batas keluaran tercapai', 'Penanda think', 'Timeout', 'Puncak PyTorch (MiB)'],
      byArm.map((v) => [
        v.arm,
        v.truncated,
        v.residualThinking,
        v.timeouts,
        fmt(v.peakTorchBytes === null ? null : v.peakTorchBytes / 1048576, 0),
      ]),
    ),
    ...evolutions.map(
      (evolution) =>
        'Pada jalur **' +
        evolution.arm +
        '**, pengendali mencatat ' +
        evolution.decisions +
        (evolution.arm === 'shadowPlain'
          ? ' keputusan kontrol. Instruksi terpilih selalu ditahan. Sebanyak '
          : ' keputusan evolusi. Sebanyak ') +
        evolution.accepted +
        ' diterima, ' +
        (evolution.decisions - evolution.accepted) +
        ' dikembalikan ke versi induk. Ada ' +
        evolution.invalid +
        ' usulan tidak valid dan ' +
        evolution.regression +
        ' regresi pada tes pengembangan.',
    ),
  ].join('\n\n');
}
export async function analyze() {
  const index: unknown = JSON.parse(readFileSync('data/index.json', 'utf8'));
  if (!Array.isArray(index) || !index.length) throw Error('No research data');
  const seen = new Set<string>();
  const reports: string[] = [];
  let slide = '';
  let matchedSlide = '';
  let confirmationSlide = '';
  const output = [];
  const transfer: TransferData[] = [];
  const ledger = [];
  for (const entry of index) {
    if (
      !record(entry) ||
      typeof entry.name !== 'string' ||
      !/^[a-z0-9-]+$/.test(entry.name) ||
      typeof entry.title !== 'string' ||
      typeof entry.note !== 'string'
    )
      throw Error('Invalid catalog');
    if (seen.has(entry.name)) throw Error('Duplicate experiment');
    seen.add(entry.name);
    const file = join('data/raw', entry.name + '.jsonl');
    const checksum = sha(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
    if (checksum !== entry.sha256) throw Error('Catalog checksum mismatch');
    if (entry.kind === 'transfer') {
      const { key, model, revision, rows } = await readTransfer(file);
      const item = {
        key,
        name: entry.name,
        checksum,
        model,
        revision,
        initial: initialAnswers(rows),
        ...analyzeTransfer(rows),
      };
      transfer.push(item);
      output.push(item);
      for (const { task, arm, result } of rows)
        ledger.push([
          entry.name,
          task,
          1,
          arm,
          result.pass,
          result.ms,
          result.input === null || result.output === null ? 'NA' : result.input + result.output,
          result.error ?? '',
        ]);
      console.log(entry.name, 'replayed', rows.length, 'trials');
      continue;
    }
    if (entry.kind === 'batch') {
      const checked = readBatch(file);
      output.push({ name: entry.name, checksum, ...checked });
      reports.push(
        [
          '## ' + entry.title,
          entry.note,
          'Masukan identik sepanjang ' +
            checked.input +
            ' token per baris. Pemanasan menghasilkan ' +
            checked.warmupValid +
            '/7 jawaban sesuai pola XML. Hanya tiga blok setelah pemanasan masuk tabel.',
          table(
            [
              'Batch',
              'XML sah',
              'TTFT (ms)',
              'Dekode/aliran (tok/s)',
              'Agregat (tok/s)',
              'Puncak (MiB)',
            ],
            checked.groups.map((g) => [
              g.width,
              g.valid + '/' + g.sequences,
              fmt(g.ttftMs),
              fmt(g.perStreamDecodeTps),
              fmt(g.aggregateTps),
              fmt(g.peakBytes / 1048576, 0),
            ]),
          ),
          'TTFT diukur dari awal tokenisasi hingga ID token pertama di CPU. Laju agregat memakai seluruh waktu batch dan semua token keluaran termasuk EOS. Laju dekode per aliran mengecualikan token pertama dan membagi waktu bersama ke seluruh aliran aktif dengan asumsi panjang seragam. Pengukuran ini tidak mencakup Pi, antrean jaringan, pengujian kode atau eksekusi alat.',
          'SHA-256 `' + checksum + '`',
        ].join('\n\n'),
      );
      continue;
    }
    if (entry.kind === 'learn' || entry.kind === 'quix') {
      const heading = ['## ' + entry.title, entry.note];
      if (entry.kind === 'learn') {
        const checked = await readLearning(file);
        const events = readFileSync(file, 'utf8')
          .trim()
          .split('\n')
          .slice(1)
          .map((s): unknown => JSON.parse(s))
          .filter(record);
        const segments = events.filter((r) => typeof r.label === 'string');
        const stream = events.find((r) => record(r.evidence))?.evidence;
        if (record(stream) && Array.isArray(stream.history)) {
          const stages = stream.history.filter(record);
          heading.push(
            'Dari ' +
              stages.length +
              ' tahap, ' +
              stages.filter((x) => x.accepted).length +
              ' pembaruan diterima. Rata-rata kehilangan kemampuan lama adalah ' +
              String(stream.forgetting ?? 'NA') +
              '. Nilai nol juga dapat terjadi bila tugas lama tidak pernah berhasil.',
          );
        }
        heading.push(
          'Seluruh tahap memakai ' +
            checked.calls +
            ' panggilan dan ' +
            fmt(checked.wallMs / 1000) +
            ' detik, termasuk pelatihan dan evaluasi.',
        );
        heading.push(
          table(
            ['Tahap', 'Panggilan', 'Waktu (s)', 'Token', 'Status'],
            segments.map((s) => [
              String(s.label),
              String(s.calls),
              fmt(Number(s.ms) / 1000),
              String(s.tokens ?? 'NA'),
              s.error
                ? 'Galat'
                : record(s.output) && typeof s.output.pass === 'boolean'
                  ? s.output.pass
                    ? 'Lulus'
                    : 'Gagal'
                  : 'Pengembangan',
            ]),
          ),
        );
        output.push({ name: entry.name, checksum, checked, stream: stream ?? null });
      } else {
        const checked = await readQuix(file);
        heading.push(
          table(
            ['Jalur', 'Lulus', 'Detik', 'Panggilan', 'Token'],
            checked.map((r) => [
              r.arm,
              r.pass ? 'Ya' : 'Tidak',
              fmt(r.ms / 1000),
              r.dispatched,
              r.tokens ?? 'NA',
            ]),
          ),
        );
        output.push({
          name: entry.name,
          checksum,
          checked: checked.map(({ answer: _, ...r }) => r),
        });
      }
      reports.push([...heading, 'SHA-256 `' + checksum + '`'].join('\n\n'));
      continue;
    }
    if (entry.kind !== 'pilot' && entry.kind !== 'confirmation') throw Error('Unknown study type');
    const isConfirmation = entry.kind === 'confirmation';
    const { rows, engine } = await (isConfirmation ? readConfirmation(file) : readArchive(file));
    const summary = stats(rows);
    const outcome = isConfirmation ? compare(rows) : null;
    const comparison = entry.name === 'matched-lfm3' ? matched(rows) : null;
    const effect = summary.paired.find(
      (p) => p.arm === 'templatePlain' && p.reference === 'shadowPlain',
    );
    if (comparison && !effect) throw Error('Missing primary contrast');
    if (comparison) {
      matchedSlide = [
        '## Apakah instruksi tambahan membantu?',
        table(
          ['Pi tanpa ekstensi', 'Lulus', 'Panggilan'],
          summary.byArm.map((a) => [a.arm, a.passed + '/' + a.attempts, a.requests]),
        ),
        'Template memakai instruksi yang dipilih. Shadow menahannya. Keduanya membayar panggilan pemilih.',
        'Instruksi berbeda pada ' +
          comparison.exposed +
          ' dari ' +
          comparison.pairs.length +
          ' pasangan. Seluruh perbedaan terjadi pada tugas ' +
          [...new Set(comparison.pairs.filter((p) => p.received).map((p) => p.task))].join(', ') +
          '.',
      ].join('\n\n');
    }
    if (entry.name === 'pilot-lfm3') {
      slide = [
        '## Hasil pilot lokal',
        table(
          ['Jalur', 'Lulus', 'Panggilan', 'Total detik'],
          summary.byArm.map((r) => [
            r.arm,
            r.passed + '/' + r.attempts,
            r.requests,
            fmt(r.totalMs / 1000),
          ]),
        ),
        'Data pengembangan. Semua kegagalan tetap dihitung. Waktu bersifat deskriptif.',
      ].join('\n\n');
      const chart = summary.byArm
        .map(
          (r) =>
            '<div>' +
            r.arm +
            '</div><div class="track"><div class="bar" style="width:' +
            r.meanSuccess * 100 +
            '%"></div></div><div>' +
            fmt(100 * r.meanSuccess) +
            '%</div>',
        )
        .join('');
      reports.push(
        '**Tingkat keberhasilan rata-rata per tugas dalam pilot**\n\n<div class="pilot" role="img" aria-label="Persentase lulus pada pilot">' +
          chart +
          '</div>',
      );
    }
    output.push({
      name: entry.name,
      checksum,
      model: engine.model,
      revision: engine.revision,
      ...(outcome ? { confirmation: outcome } : {}),
      ...(comparison ? { comparison } : {}),
      ...summary,
    });
    for (const { task, rep, arm, result } of rows)
      ledger.push([
        entry.name,
        task,
        rep,
        arm,
        result.pass,
        result.ms,
        result.tokens ?? 'NA',
        result.error ?? '',
      ]);
    if (outcome) {
      if (confirmationSlide) throw Error('Multiple primary confirmations');
      const rendered = confirmationReport(outcome, summary);
      confirmationSlide = rendered.slide;
      reports.unshift(
        ['## ' + entry.title, entry.note, rendered.text, 'SHA-256 `' + checksum + '`'].join('\n\n'),
      );
      console.log(entry.name, 'confirmed', rows.length, 'trials');
      continue;
    }
    reports.push(
      [
        '## ' + entry.title,
        entry.note,
        ...(comparison && effect
          ? [
              'Dari ' +
                comparison.pairs.length +
                ' pasangan template dan shadow, ' +
                comparison.aligned +
                ' cocok pada keluaran awal, pilihan serta umpan balik kontrol. Pada ' +
                comparison.exposed +
                ' pasangan yang cocok, pekerja menerima instruksi berbeda. Jawaban kedua berbeda pada ' +
                comparison.changed +
                ' pasangan yang cocok. Selisih lulus template dikurangi shadow pada semua tugas adalah **' +
                fmt(effect.quality * 100) +
                ' poin persentase**. Pasangan yang gagal tetap masuk penyebut.',
            ]
          : []),
        narrative(rows),
        'Berkas `' + file.replaceAll('\\', '/') + '` dengan SHA-256 `' + checksum + '`.',
      ].join('\n\n'),
    );
    console.log(entry.name, 'replayed', rows.length, 'trials');
  }
  if (!slide) throw Error('Missing main pilot');
  if (!confirmationSlide) throw Error('Missing primary confirmation');
  const recent = transferReport(transfer);
  const additional = await analyzeSupplement();
  const harness = await harnessReport();
  const fresh = await freshReport();
  const v6 = await v6Report();
  output.push(...v6.studies);
  ledger.push(...v6.ledger);
  output.push(...fresh.studies);
  ledger.push(...fresh.ledger);
  output.push(harness.summary);
  ledger.push(...harness.ledger);
  output.push({ name: 'nanbeige', ...additional.study });
  ledger.push(...additional.ledger);
  reports.unshift(v6.text, fresh.text, harness.text, additional.text, recent.text);
  mkdirSync('data/derived', { recursive: true });
  const artifacts = {
    'v6.md': v6.overview + '\n',
    'fresh.md': fresh.chart + '\n',
    'harness.md': harness.overview + '\n',
    'transfer.md': recent.chart + '\n',
    'slide.md':
      [
        slide,
        matchedSlide,
        confirmationSlide,
        recent.slide,
        additional.slide,
        harness.slide,
        fresh.slide,
        v6.slide,
      ]
        .filter(Boolean)
        .join('\n\n') + '\n',
    'summary.json': JSON.stringify(output, null, 2) + '\n',
    'trials.csv':
      ['study,task,rep,arm,pass,ms,tokens,error', ...ledger.map((x) => x.join(','))].join('\n') +
      '\n',
    'results.md': reports.join('\n\n') + '\n',
  };
  for (const [name, data] of Object.entries(artifacts))
    writeFileSync(join('data/derived', name), data);
  const hashes = Object.entries(artifacts)
    .map(([name, data]) => sha(data) + '  ' + name)
    .join('\n');
  writeFileSync('data/derived/SHA256SUMS', hashes + '\n');
  console.log(hashes);
}
