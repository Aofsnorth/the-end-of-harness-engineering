import { table, fmt } from '../markdown.mts';
import { labels } from '../transfer/report.mts';
import type { supplementalStudy } from './compare.mts';

type Comparison = Awaited<ReturnType<typeof supplementalStudy>>;
const method = { ...labels, pi: 'Pi satu panggilan' };
const status = (ok: boolean) => (ok ? 'Lulus' : 'Gagal');

export function supplementReport(study: Comparison) {
  const { groups, pairs, vsPi, vsRetry, vsFormat, vsSearch } = study;
  const results = groups.map((g) => [method[g.arm], g.passed + '/' + g.n, g.calls, g.checks]);
  const totals = table(
    ['Metode', 'Lulus', 'Panggilan', 'Cek kandidat', 'Token', 'Detik', 'Galat'],
    groups.map((g, index) => [...results[index], g.tokens ?? 'NA', fmt(g.ms / 1000, 2), g.errors]),
  );
  const differences = table(
    ['Lawan v4', 'Menang', 'Seri', 'Kalah', 'Selisih (pp)', 'Interval 95% (pp)', 'p eksak'],
    [vsPi, vsRetry, vsFormat, vsSearch].map((d, i) => [
      [method.pi, labels.retry4, labels.formatRetry, labels.searchOnly][i],
      d.wins,
      d.ties,
      d.losses,
      fmt(100 * d.delta, 2),
      d.ci ? d.ci.map((n) => fmt(100 * n, 2)).join(' hingga ') : 'NA',
      fmt(d.exactP, 4),
    ]),
  );
  const tasks = table(
    ['Soal', 'Pi', 'Retry', 'Retry + format', 'TEOHE v4', 'Pencarian saja'],
    pairs.map((p) => [
      p.task,
      status(p.pi),
      status(p.retry),
      status(p.formatted),
      status(p.adaptive),
      status(p.search),
    ]),
  );
  const routes = (name: string) => pairs.filter((p) => p.route === name).length;
  const text = [
    '## Nanbeige4.3-3B dengan Pi dan Retry',
    'Studi tambahan eksploratif pada 12 soal transfer yang sama. Pi dijalankan satu kali per soal dalam blok terpisah. Keempat metode lainnya mengikuti urutan transfer tetap. Semua jalur model memakai bobot yang sama, dikuantisasi saat pemuatan dengan NF4 dan komputasi BF16. Pencarian saja berjalan tanpa model. Waktu dipengaruhi urutan blok dan beban perangkat.',
    totals,
    'Cek kandidat menghitung pengujian selama pemilihan jawaban. Pi langsung mengirim jawaban untuk penilaian akhir. Pemeriksaan kode awal dan tes akhir berlaku bagi semua metode.',
    differences,
    'Selisih adalah proporsi lulus v4 dikurangi pembanding dalam poin persentase. Interval dan uji eksak bersifat eksploratif. NA menandai interval yang seluruh pengulangannya identik atau uji tanpa pasangan berbeda.',
    tasks,
    'Prompt awal sama pada ' +
      pairs.filter((p) => p.alignedPrompt).length +
      ' soal dan teks awal sama pada ' +
      pairs.filter((p) => p.alignedText).length +
      ' soal di keempat jalur model. Dari keberhasilan v4, ' +
      routes('raw') +
      ' memakai jawaban utuh, ' +
      routes('format') +
      ' memakai pemformatan dan ' +
      routes('edit') +
      ' memakai edit lokal.',
    'Profil `' +
      study.model +
      '` revisi `' +
      study.revision +
      '`. Protokol tambahan di `docs/adr/nanbeige.md`. SHA-256 arsip Pi `' +
      study.checksums[0] +
      '` dan arsip transfer `' +
      study.checksums[1] +
      '`.',
  ].join('\n\n');
  const slide = [
    '## Nanbeige4.3-3B dengan NF4 lokal',
    table(['Metode', 'Lulus', 'Panggilan', 'Cek kandidat'], results),
    'Pi satu panggilan diukur langsung. Kedua belas soal telah digunakan pada uji transfer sebelumnya. Hasil ini bersifat eksploratif.',
  ].join('\n\n');
  return { text, slide };
}
