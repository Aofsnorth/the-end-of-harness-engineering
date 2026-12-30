import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { fileHash } from '../manifest.mts';
import { fmt, table } from '../markdown.mts';
import { matrix, matrixPath, type Method } from './matrix.mts';
import { readHarness } from './study.mts';
import { summarize } from './stats.mts';
import { failureBreakdown, formatAnalysis } from './format-analysis.mts';
import { chart } from './chart.mts';

const names: Record<Method, string> = {
  pi: 'Pi',
  retry4: 'Retry',
  formatRetry: 'Retry + format',
  teohe4: 'TEOHE v4',
  opencode: 'OpenCode',
  claude: 'Claude Code',
  deepseek: 'DeepSeek Harness',
  minimax: 'MiniMax Code',
};
const seconds = (n: number | null) => (n === null ? 'NA' : fmt(n / 1000, 2));
type Summary = ReturnType<typeof summarize>;
function costs({ groups }: Summary) {
  return table(
    ['Konfigurasi', 'Lulus', 'Token', 'Detik', 'Token/lulus', 'Detik/lulus'],
    groups.map((g) => [
      names[g.method],
      g.passed + '/' + g.n,
      g.tokens ?? 'NA',
      seconds(g.ms),
      fmt(g.tokensPerPass),
      seconds(g.msPerPass),
    ]),
  );
}

function details({ groups, pairs, contrasts }: Summary) {
  return [
    table(
      ['Konfigurasi', 'Upaya', 'Cek', 'Input', 'Output', 'Inferensi (s)', 'Batas panjang', 'Galat'],
      groups.map((g) => [
        names[g.method],
        g.calls,
        g.checks,
        g.input ?? 'NA',
        g.output ?? 'NA',
        seconds(g.inferenceMs),
        g.truncated,
        g.errors,
      ]),
    ),
    'Upaya menghitung permintaan yang dicoba. Cek menghitung pemeriksaan kandidat publik. Inferensi mencakup waktu di server model. Batas panjang menghitung respons yang mencapai batas keluaran. Galat infrastruktur tetap masuk penyebut. Token yang diterima gateway tetap dihitung meskipun CLI tidak mengembalikan teks. NA menandai agregat yang tidak lengkap atau penyebut nol.',
    table(
      ['Lawan v4', 'Menang', 'Seri', 'Kalah', 'p eksak'],
      contrasts.map((d) => [names[d.method], d.wins, d.ties, d.losses, fmt(d.exactP, 4)]),
    ),
    'Uji eksak dua sisi bersifat eksploratif. Tabel berikut mencantumkan setiap metode yang lulus. Periksa baris yang gagal pada CSV untuk membedakan kesalahan program dari kegagalan layanan.',
    table(
      ['Soal', 'Metode yang lulus'],
      pairs.map((row) => [
        row.task,
        groups
          .filter((g) => row.passed[g.method])
          .map((g) => names[g.method])
          .join(', ') || 'Tidak ada',
      ]),
    ),
  ].join('\n\n');
}

export async function harnessReport() {
  const path = 'data/supplement/cli-nanbeige.jsonl';
  const index = JSON.parse(readFileSync('data/supplement/harness.json', 'utf8'));
  const checksum = fileHash(path);
  if (!isDeepStrictEqual(index, { plan: fileHash(matrixPath), log: checksum }))
    throw Error('CLI archive changed');
  const plan = matrix();
  const { rows, versions } = await readHarness(path);
  const result = summarize(rows, plan.methods);
  const ledger = rows.map(({ task, method, result: r, unreturned }) => [
    'cli-nanbeige',
    task,
    1,
    method,
    r.pass,
    r.ms,
    r.input !== null && r.output !== null
      ? r.input + r.output
      : unreturned?.usage
        ? unreturned.usage.input + unreturned.usage.output
        : 'NA',
    r.error ?? '',
  ]);
  const formatting = formatAnalysis(rows, ['pi', ...plan.clients]);
  const failures = failureBreakdown(rows, plan.methods);
  const summary = {
    failures,
    formatting,
    name: 'cli-nanbeige',
    model: plan.profile.model,
    versions,
    checksum,
    ...result,
  };
  const text = [
    '## Biaya dan waktu delapan konfigurasi dengan Nanbeige',
    'Studi tambahan mengacak semua konfigurasi pada satu server Nanbeige4.3-3B NF4. Setiap CLI menggunakan satu panggilan tanpa alat. Tiga strategi di atas Pi dapat meminta revisi hingga empat panggilan total. Teks sistem bawaan tiap CLI ikut dihitung. Beban lokal meliputi peluncuran CLI, pemeriksaan dan kegagalan. Pemuatan awal model dikecualikan.',
    costs(result),
    'Biaya per keberhasilan = jumlah sumber daya untuk seluruh soal dibagi banyaknya soal yang lulus. Token merupakan ukuran pemakaian model. Harga API dan energi tidak diukur. Perbedaan waktu satu kali pengukuran tidak menjamin penghematan pada penggunaan berikutnya.',
    details(result),
    '### Mengapa percobaan gagal?',
    'Setiap kegagalan masuk satu kategori berdasarkan jawaban akhir. Galat mencakup kegagalan pengiriman antara model, gateway dan CLI. Kolom format mencatat teks yang tidak memenuhi tata bahasa ekspresi. Kolom publik dan privat mencatat kegagalan eksekusi atau hasil yang tidak cocok pada kasus terkait.',
    table(
      ['Metode', 'Galat', 'Format', 'Publik', 'Privat'],
      failures.map((g) => [names[g.method], g.service, g.syntax, g.public, g.private]),
    ),
    '### Analisis tambahan atas respons pertama',
    'Berikut simulasi pemformatan pada jawaban yang berhasil dikembalikan. Semua CLI diberi aturan pengambilan ekspresi pertama yang sama dari protokol v4. Tidak ada revisi atau inferensi tambahan. Hasil ini dipisahkan dari skor asli dan tidak menghasilkan estimasi waktu baru. Lihat `docs/adr/harness-format.md`.',
    table(
      ['CLI', 'Lulus asli', 'Dengan format', 'Soal tambahan'],
      formatting.map((f) => [
        names[f.method],
        f.original,
        f.formatted,
        f.restored.join(', ') || 'Tidak ada',
      ]),
    ),
    'Versi Pi 1.12.0. ' +
      plan.clients.map((key) => names[key] + ' ' + versions[key]).join(', ') +
      '. Rencana dan keterbatasan tersedia di `docs/adr/harness.md`. SHA-256 `' +
      checksum +
      '`.',
  ].join('\n\n');
  const slide = [
    '## Sumber daya per soal yang berhasil',
    table(
      ['Konfigurasi', 'Lulus', 'Token/lulus', 'Detik/lulus'],
      result.groups.map((g) => [
        names[g.method],
        g.passed + '/' + g.n,
        fmt(g.tokensPerPass),
        seconds(g.msPerPass),
      ]),
    ),
    'Nanbeige lokal, 12 soal, tanpa alat. Biaya mencakup semua upaya yang gagal.',
  ].join('\n\n');
  return { summary, ledger, text, slide, overview: chart(result.groups, names) };
}
