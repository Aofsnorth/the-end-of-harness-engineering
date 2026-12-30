import { fmt, table } from '../markdown.mts';
import type { stats } from '../statistics.mts';
import type { compare } from './compare.mts';

const labels: Record<string, string> = { pi: 'Pi', retry4Plain: 'Retry', teohe3Plain: 'TEOHE v3' };
const stages: Record<string, string> = {
  direct: 'Awal',
  revision: 'Revisi pertama',
  selected: 'Kebijakan pilihan',
  fallback: 'Cadangan tetap',
  error: 'Galat',
  failed: 'Gagal',
};
const verdict = (passed: boolean) => (passed ? 'Lulus' : 'Gagal');

export function confirmationReport(
  outcome: ReturnType<typeof compare>,
  summary: ReturnType<typeof stats>,
) {
  const { pairs, vsPi, vsRetry } = outcome;
  const arms = summary.byArm;
  const rate = (n: number) => fmt(100 * n) + '%';
  const firstSame = pairs.filter((p) => p.samePrompt).length;
  const responseSame = pairs.filter((p) => p.sameOutput).length;
  const revisions = pairs.filter((p) => p.sameRevision !== null);
  const selectors = pairs.filter((p) => p.selector);
  const count = (route: keyof typeof stages) => pairs.filter((p) => p.route === route).length;
  const deltas = [vsPi, vsRetry].map((d, i) => [
    i === 0 ? 'Pi' : 'Retry',
    d.wins,
    d.ties,
    d.losses,
    fmt(100 * d.delta),
    d.ci ? d.ci.map((x) => fmt(100 * x)).join(' hingga ') : 'NA',
    fmt(d.exactP, 4),
  ]);
  const scores = arms.map((a) => [
    labels[a.arm],
    a.passed + '/' + a.attempts,
    rate(a.meanSuccess),
    a.requests,
  ]);
  const headline = 'TEOHE v3 dibanding Pi pada ' + pairs.length + ' soal';
  const attribution =
    'Dari jawaban TEOHE v3 yang lulus, ' +
    count('direct') +
    ' berasal dari upaya awal, ' +
    count('revision') +
    ' dari revisi pertama, ' +
    count('selected') +
    ' dari kebijakan pilihan dan ' +
    count('fallback') +
    ' dari instruksi cadangan.';
  const text = [
    table(
      ['Metode', 'Lulus', 'Persentase', 'Panggilan', 'Detik', 'Detik/lulus', 'Token/lulus'],
      arms.map((a, i) => [
        ...scores[i],
        fmt(a.totalMs / 1000),
        fmt(a.msPerPass === null ? null : a.msPerPass / 1000),
        fmt(a.tokensPerPass),
      ]),
    ),
    '### Perbandingan berpasangan',
    table(
      ['Lawan TEOHE v3', 'Menang', 'Seri', 'Kalah', 'Selisih (pp)', 'Interval 95% (pp)', 'p eksak'],
      deltas,
    ),
    'Menang berarti hanya TEOHE v3 yang lulus. Seri juga mencakup pasangan yang sama-sama gagal. Selisih dinyatakan dalam poin persentase (pp). Interval bootstrap dan uji McNemar eksak dua sisi bersifat eksploratif. NA menunjukkan tidak ada variasi untuk interval atau tidak ada pasangan yang berbeda untuk uji eksak. Sampel kecil yang disusun secara sengaja tidak membuktikan kesetaraan statistik.',
    '### Dari mana hasilnya berasal?',
    attribution +
      ' Pemilih dipanggil pada ' +
      selectors.length +
      ' soal dan mengirim ' +
      selectors.filter((p) => p.validEdit).length +
      ' usulan sah. Keberhasilan setelah kebijakan terpilih belum membuktikan kontribusi kausal pemilih.',
    'Prompt efektif pertama identik pada ' +
      firstSame +
      '/' +
      pairs.length +
      ' kelompok. Teks awal juga sama pada ' +
      responseSame +
      ' kelompok. Untuk ' +
      revisions.length +
      ' soal yang mencapai revisi, prompt revisi pertama sama pada ' +
      revisions.filter((p) => p.sameRevision).length +
      ' soal.',
    table(
      ['Soal', 'Pi', 'Retry', 'TEOHE v3', 'Tahap hasil TEOHE'],
      pairs.map((p) => [
        p.task,
        verdict(p.pi),
        verdict(p.retry),
        verdict(p.adaptive),
        stages[p.route] ?? 'Tidak dikenal',
      ]),
    ),
    '### Biaya dan kegagalan',
    table(
      ['Metode', 'Input', 'Output', 'Median (s)', 'p95 (s)', 'Galat', 'Timeout', 'Puncak (MiB)'],
      arms.map((a) => [
        labels[a.arm],
        a.input ?? 'NA',
        a.output ?? 'NA',
        fmt(a.medianMs / 1000),
        fmt(a.p95Ms / 1000),
        a.errors,
        a.timeouts,
        fmt(a.peakTorchBytes === null ? null : a.peakTorchBytes / 1048576, 0),
      ]),
    ),
    'Biaya per keberhasilan memasukkan seluruh upaya gagal. Waktu mencakup Pi, model dan verifikasi setelah pemanasan. Token tidak dikonversi ke nilai uang. Semua pengukuran menggunakan satu aliran model.',
  ].join('\n\n');
  const slide = [
    '## ' + headline,
    table(['Metode', 'Lulus', 'Persentase', 'Panggilan'], scores),
    'Melawan Pi, TEOHE v3 menang ' +
      vsPi.wins +
      ', seri ' +
      vsPi.ties +
      ' dan kalah ' +
      vsPi.losses +
      ' kali.',
    attribution,
  ].join('\n\n');
  return { text, slide };
}
