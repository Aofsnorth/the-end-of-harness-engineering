import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { fileHash } from '../manifest.mts';
import { fmt, table } from '../markdown.mts';
import { frozen, path } from './protocol.mts';
import { summarize } from './stats.mts';
import type { Arm } from './strategy.mts';
import { readFresh } from './study.mts';
import { deliveries, deliveryChart } from './delivery.mts';
import { challenge } from './challenge.mts';
import { diagnosticsHash } from './diagnostics.mts';
import { residualAnalysis } from './counterfactual.mts';

export const labels: Record<Arm, string> = {
  pi: 'Pi',
  retry4: 'Retry',
  formatRetry: 'Retry + format',
  teohe4: 'TEOHE v4',
  teohe5: 'TEOHE v5',
  searchOnly: 'Pencarian saja',
};
type Summary = ReturnType<typeof summarize>;
const seconds = (ms: number | null) => (ms === null ? 'NA' : fmt(ms / 1000, 2));
const list = (items: string[]) => items.join(', ') || 'tidak ada';

function section(model: string, checksum: string, { groups, contrasts, pairs }: Summary) {
  const local = pairs.filter((p) => p.local);
  const shortcut = local.filter((p) => p.pass.teohe5);
  const promoted = contrasts.filter((c) => c.dominates).map((c) => labels[c.arm]);
  return [
    '### ' + model,
    table(
      [
        'Strategi',
        'Lulus',
        'Panggilan',
        'Cek',
        'Galat',
        'Detik',
        'Token',
        's/lulus',
        'Token/lulus',
      ],
      groups.map((g) => [
        labels[g.arm],
        g.passed + '/' + g.n,
        g.calls,
        g.checks,
        g.errors,
        seconds(g.ms),
        g.tokens ?? 'NA',
        seconds(g.msPerPass),
        fmt(g.tokensPerPass),
      ]),
    ),
    'V5 melewati model pada ' +
      local.length +
      ' soal (' +
      list(local.map((p) => p.task)) +
      '). Sebanyak ' +
      shortcut.length +
      ' di antaranya lulus penilaian akhir. Soal v5 yang lulus publik tetapi gagal di akhir adalah ' +
      list(pairs.filter((p) => p.publicOnly).map((p) => p.task)) +
      '.',
    table(
      ['V5 melawan', 'Menang', 'Seri', 'Kalah', 'Selisih (pp)', 'IK 95% (pp)', 'p eksak'],
      contrasts.map((c) => [
        labels[c.arm],
        c.wins,
        c.ties,
        c.losses,
        fmt(100 * c.delta),
        c.ci ? c.ci.map((v) => fmt(100 * v)).join(' hingga ') : 'NA',
        fmt(c.exact, 4),
      ]),
    ),
    'Kontrol yang dikalahkan pada kedua rasio tanpa regresi per soal dan tanpa galat adalah ' +
      list(promoted) +
      '. Angka ini bersifat deskriptif. Selisih dihitung dalam poin persentase. Interval memakai bootstrap berpasangan. Uji eksak McNemar dua sisi hanya memakai pasangan berbeda. NA berlaku bila rasio tidak tersedia, interval degenerat atau semua hasil berpasangan sama.',
    'Di antara jalur yang meminta inferensi, jumlah soal dengan prompt pertama identik adalah ' +
      pairs.filter((p) => p.samePrompt).length +
      '/12. Jumlah dengan keluaran pertama identik adalah ' +
      pairs.filter((p) => p.sameOutput).length +
      '/12.',
    table(
      ['Soal', 'Jalur v5', 'Metode yang lulus'],
      pairs.map((p) => [
        p.task,
        p.local ? 'Lokal' : 'Fallback',
        list(groups.filter((g) => p.pass[g.arm]).map((g) => labels[g.arm])),
      ]),
    ),
    'SHA-256 `' + checksum + '`.',
  ].join('\n\n');
}

export async function freshReport() {
  const index = JSON.parse(readFileSync('data/fresh/index.json', 'utf8'));
  const logs: Record<string, string> = {};
  const studies = [];
  const ledger = [];
  const sections = [];
  const overview = [];
  const series: Record<string, ReturnType<typeof deliveries>> = {};
  for (const key of Object.keys(frozen().profiles)) {
    const run = await readFresh('data/fresh/' + key + '.jsonl');
    if (run.key !== key) throw Error('Swapped fresh profiles');
    const { model, revision } = run.profile;
    logs[key] = run.checksum;
    const summary = summarize(run.rows);
    const name = 'fresh-' + key;
    const diagnostic = challenge(run.rows);
    const residual = residualAnalysis(run.rows);
    series[key] = deliveries(run.rows);
    studies.push({
      name,
      model,
      revision,
      checksum: run.checksum,
      delivery: series[key],
      diagnostic,
      residual,
      ...summary,
    });
    for (const { task, arm, result: r } of run.rows)
      ledger.push([
        name,
        task,
        1,
        arm,
        r.pass,
        r.ms,
        r.input === null || r.output === null ? 'NA' : r.input + r.output,
        r.error ?? '',
      ]);
    sections.push(section(model, run.checksum, summary));
    sections.push(
      '#### Pencarian contoh penyangkal di luar skor utama',
      'Dari ' +
        diagnostic.checked +
        ' jawaban yang lulus, ' +
        diagnostic.failures.length +
        ' gagal dalam pemeriksaan tambahan hingga ' +
        diagnostic.casesPerAnswer +
        ' masukan per jawaban. Pemeriksaan ini dilakukan setelah penilaian, di luar biaya percobaan. Hasil utama tetap. Lihat `docs/adr/fresh-challenge.md`.',
    );
    if (diagnostic.failures.length)
      sections.push(
        table(
          ['Soal', 'Jalur', 'Contoh pertama'],
          diagnostic.failures.map((f) => [f.task, labels[f.arm], f.witness]),
        ),
      );
    sections.push(
      '#### Simulasi setelah melihat hasil LFM3',
      'Kelanjutan pencarian dari draf v5 memakai ' +
        residual.added +
        ' cek publik tambahan yang masih berada dalam batas 64 per soal. Hasil simulasi ' +
        residual.passed +
        '/12. Tambahan soal yang lulus dibanding v5 adalah ' +
        list(residual.recovered) +
        '. Kegagalan pada pemeriksaan tambahan dari jawaban yang lulus sebanyak ' +
        residual.extraFailures +
        '. Tidak ada inferensi baru atau pengukuran waktu strategi gabungan. Simulasi ini tidak termasuk 144 percobaan utama. Lihat `docs/adr/fresh-residual.md`.',
    );
    for (const g of summary.groups.filter((g) => g.arm !== 'searchOnly'))
      overview.push([
        model.split('/')[1],
        labels[g.arm],
        g.passed + '/' + g.n,
        seconds(g.msPerPass),
        fmt(g.tokensPerPass),
      ]);
  }
  if (!isDeepStrictEqual(index, { plan: fileHash(path), diagnostics: diagnosticsHash(), logs }))
    throw Error('Fresh archive changed');
  const text = [
    '## V5 pada dua model dan 12 keluarga soal baru',
    'Satu kali pengukuran setiap metode per soal. Pi hanya menjawab sekali. Metode revisi menggunakan hingga empat panggilan. Pencarian saja memeriksa kode awal tanpa model. V5 mendahulukan pencarian, menerima kandidat tunggal dari pemindaian lengkap, dan memakai Retry + format jika ragu. Durasi dan token per keberhasilan mencakup semua upaya, termasuk kegagalan. Lihat `docs/adr/fresh.md`.',
    ...sections,
  ].join('\n\n');
  const slide = [
    '## Bisakah v5 melewati panggilan model?',
    table(['Model lokal', 'Metode', 'Lulus', 's/lulus', 'Token/lulus'], overview),
    'V5 menghemat panggilan. Pada LFM3, v4 lebih hemat per solusi karena menyelesaikan dua soal tambahan.',
  ].join('\n\n');
  return { studies, ledger, text, slide, chart: deliveryChart(series, labels) };
}
