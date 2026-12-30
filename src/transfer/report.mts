import { fmt, table } from '../markdown.mts';
import type { analyzeTransfer } from './stats.mts';
import { primary } from './protocol.mts';
import type { initialAnswers } from '../supplement/initial.mts';

type TransferSummary = ReturnType<typeof analyzeTransfer>;
export type TransferData = TransferSummary & {
  key: string;
  model: string;
  revision: string;
  checksum: string;
  name: string;
  initial: ReturnType<typeof initialAnswers>;
};
export const labels = {
  retry4: 'Retry',
  formatRetry: 'Retry + format',
  teohe4: 'TEOHE v4',
  searchOnly: 'Pencarian saja',
};
const verdict = (result: boolean) => (result ? 'Lulus' : 'Gagal');
const source: Record<string, string> = {
  raw: 'Respons utuh',
  format: 'Format',
  edit: 'Edit lokal',
  failed: 'Gagal',
};
const sec = (ms: number | null) => fmt(ms === null ? null : ms / 1000, 2);

function overview(study: TransferData) {
  const name = study.key === 'lfm3' ? 'LFM3 · 1,7B' : 'Qwen Coder · 0,5B';
  const bars = study.groups.map(({ arm, passed, n }) => {
    const width = (100 * passed) / n;
    return [
      '<span>' + labels[arm] + '</span>',
      '<div class="track" aria-hidden="true"><div class="bar ' +
        arm +
        '" style="width:' +
        width +
        '%"></div></div>',
      '<strong>' + passed + '/' + n + '</strong>',
    ].join('');
  });
  return (
    '<div><strong>' + name + '</strong><div class="comparison">' + bars.join('') + '</div></div>'
  );
}

function section(study: TransferData) {
  const { pairs, groups, vsRetry, vsFormat, vsSearch } = study;
  const contrasts = [vsRetry, vsFormat, vsSearch].map((c, i) => [
    ['Retry', 'Retry + format', 'Pencarian saja'][i],
    c.wins,
    c.ties,
    c.losses,
    fmt(c.delta * 100),
    c.ci ? c.ci.map((n) => fmt(n * 100)).join(' hingga ') : 'NA',
    fmt(c.exactP, 4),
  ]);
  const count = (route: string) => pairs.filter((x) => x.route === route).length;
  return [
    '### ' + study.model,
    table(
      ['Metode', 'Lulus', 'Panggilan', 'Cek publik', 'Detik', 'Detik/lulus', 'Token/lulus'],
      groups.map((g) => [
        labels[g.arm],
        g.passed + '/' + g.n,
        g.calls,
        g.checks,
        sec(g.ms),
        sec(g.msPerPass),
        fmt(g.tokensPerPass),
      ]),
    ),
    'Dari tugas yang lulus dengan TEOHE v4, ' +
      count('raw') +
      ' memakai jawaban utuh, ' +
      count('format') +
      ' memakai pemformatan dan ' +
      count('edit') +
      ' memakai perubahan lokal. Prompt awal ketiga jalur model sama untuk ' +
      pairs.filter((p) => p.samePrompt).length +
      ' soal. Teks awal sama untuk ' +
      pairs.filter((p) => p.sameOutput).length +
      ' soal.',
    table(
      ['Lawan v4', 'Menang', 'Seri', 'Kalah', 'Selisih (pp)', 'Interval 95% (pp)', 'p eksak'],
      contrasts,
    ),
    table(
      ['Soal', 'Retry', 'Retry + format', 'Pencarian saja', 'TEOHE v4', 'Tahap v4'],
      pairs.map((p) => [
        p.task,
        verdict(p.retry),
        verdict(p.formatted),
        verdict(p.search),
        verdict(p.adaptive),
        source[p.route] ?? 'NA',
      ]),
    ),
    table(
      ['Metode', 'Input', 'Output', 'Median (s)', 'p95 (s)', 'Galat', 'Timeout', 'Puncak (MiB)'],
      groups.map((g) => [
        labels[g.arm],
        g.input ?? 'NA',
        g.output ?? 'NA',
        sec(g.medianMs),
        sec(g.p95Ms),
        g.errors,
        g.timeouts,
        fmt(g.peakBytes === null ? null : g.peakBytes / 1048576, 0),
      ]),
    ),
    'Revisi `' +
      study.revision +
      '`. Arsip `data/raw/' +
      study.name +
      '.jsonl`. SHA-256 `' +
      study.checksum +
      '`.',
  ].join('\n\n');
}

export function transferReport(data: TransferData[]) {
  if (
    data.length !== primary.length ||
    primary.some((key) => data.filter((d) => d.key === key).length !== 1)
  )
    throw Error('Incomplete primary transfer matrix');
  const matrix = table(
    ['Metode', ...data.map((d) => (d.key === 'lfm3' ? 'LFM3' : 'Qwen Coder'))],
    data[0].groups.map((g) => [
      labels[g.arm],
      ...data.map((d) => {
        const x = d.groups.find((r) => r.arm === g.arm);
        if (!x) throw Error('Missing transfer arm');
        return x.passed + '/' + x.n;
      }),
    ]),
  );
  const slide = [
    '## Mampukah TEOHE v4 mengalahkan retry?',
    matrix,
    'Kedua model menjalankan 12 soal baru yang sama. Setiap jalur mendapat hingga empat panggilan model dan 64 pemeriksaan publik.',
    'Pencarian saja mengubah ekspresi awal tanpa memanggil model.',
  ].join('\n\n');
  const text = [
    '## TEOHE v4 dan retry pada dua model',
    matrix,
    '**Analisis tambahan sesudah pengukuran.** ' +
      data
        .map(
          (d) =>
            d.model +
            ' meluluskan ' +
            d.initial.passed +
            ' dari ' +
            d.initial.tasks.length +
            ' soal pada jawaban pertama.',
        )
        .join(' ') +
      ' Penghitungan ini memakai teks utuh respons pertama jalur Retry melalui Pi. Tidak ada pengukuran Pi terpisah atau perkiraan waktu Pi pada kedua model ini. Bandingkan dengan blok Pi langsung pada Nanbeige.',
    'Satu soal dinilai lulus jika seluruh pengujian publik dan privat berhasil. Pencarian saja menggunakan kode awal tanpa model. Pengukuran ini diulang dalam setiap jadwal sebagai kontrol. Tidak ada penggabungan kedua model menjadi 24 keluarga soal.',
    'Menang, seri dan kalah dibaca dari sisi TEOHE v4. Selisih dan interval bootstrap adalah poin persentase (pp). Uji McNemar eksak dua sisi dan interval hanya eksploratif. Jumlah panggilan dan cek publik aktual dapat berbeda. Waktu per keberhasilan mencakup seluruh kegagalan.',
    ...data.map(section),
  ].join('\n\n');
  const chart = [
    '**Soal yang lulus seluruh tes pada uji transfer**',
    '<div class="transfer-chart">' + data.map(overview).join('') + '</div>',
  ].join('\n\n');
  return { slide, text, chart };
}
