import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { fmt, table } from '../markdown.mts';
import { fileHash } from '../manifest.mts';
import { decision, names } from './explain.mts';
import { integrate, integrationHash } from './integration.mts';
import { frozen, path } from './protocol.mts';
import { summarize } from './stats.mts';
import { readV6 } from './study.mts';
import { chart } from './visual.mts';

const seconds = (n: number | null) => (n === null ? 'NA' : fmt(n / 1000, 2));
type Group = ReturnType<typeof summarize>['groups'][number];
type Run = Awaited<ReturnType<typeof readV6>>;
function costTable(groups: Group[]) {
  return table(
    ['Jalur', 'Lulus', 'Detik total', 'Token', 's/lulus¹', 'Token/lulus', 'Singkat'],
    groups.map((g) => [
      names[g.arm],
      g.passed + '/' + g.n,
      seconds(g.ms),
      g.tokens ?? 'NA',
      seconds(g.chargedMsPerPass),
      fmt(g.tokensPerPass),
      g.short,
    ]),
  );
}
function block(run: Run) {
  const { rows, setupMs, policy, model, checksum, key, revision } = run;
  const analysis = summarize(rows, setupMs);
  const integration = integrate(rows);
  const name = 'v6-' + key;
  const { groups, contrasts, pairs } = analysis;
  const ledger = rows.map(({ task, arm, result: r }) => [
    name,
    task,
    1,
    arm,
    r.pass,
    r.ms,
    r.input === null || r.output === null ? 'NA' : r.input + r.output,
    r.error ?? '',
  ]);
  const text = [
    '### ' + model,
    'Kalibrasi ' +
      setupMs +
      ' ms. Urutan awal `' +
      policy.parent +
      '`, usulan `' +
      policy.proposal +
      '`. Validasi menghabiskan ' +
      policy.validation.baseline.checks +
      ' cek pada induk dan ' +
      policy.validation.candidate.checks +
      ' pada usulan. Keputusan ' +
      (policy.accept ? 'menerima program baru.' : 'mempertahankan program induk.'),
    costTable(groups),
    '¹ Detik per solusi memasukkan satu kali kalibrasi untuk setiap varian V6. Detik total hanya mencakup pengukuran tugas. Semua kegagalan ikut dihitung. Singkat adalah jumlah solusi yang diserahkan dalam 10 detik dengan paling banyak 512 token, sebelum biaya kalibrasi. NA menandai penyebut nol atau pemakaian tidak terukur.',
    table(
      ['Jalur', 'Panggilan', 'Cek', 'Hit cache', 'Ditolak tambahan', 'Publik saja', 'Galat'],
      groups.map((g) => [
        names[g.arm],
        g.calls,
        g.checks,
        g.cached,
        g.guardRejected,
        g.publicOnly,
        g.errors,
      ]),
    ),
    'Cek menghitung kandidat yang diuji. Hit cache tetap mengurangi kuota. Ditolak tambahan menghitung kandidat yang lulus tiga contoh pertama tetapi ditolak kelompok kedua. Publik saja menghitung jawaban akhir yang lolos enam contoh pengembangan tetapi gagal di akhir.',
    table(
      ['V6 melawan', 'Menang', 'Seri', 'Kalah', 'p eksak', 'Lebih hemat¹', 'Impas²'],
      contrasts.map((c) => [
        names[c.arm],
        c.wins,
        c.ties,
        c.losses,
        fmt(c.exact, 4),
        c.dominates ? 'Ya' : 'Tidak',
        c.breakEvenTasks ?? 'NA',
      ]),
    ),
    '¹ Kedua rasio lebih rendah tanpa regresi per soal, tanpa galat dan dengan sedikitnya satu keberhasilan di kedua kelompok. ² Perkiraan jumlah tugas untuk menutup biaya tambahan kalibrasi pada penghematan waktu rata-rata yang teramati. Uji McNemar eksak dua sisi hanya memakai pasangan berbeda. Tidak ada pengujian konfirmatori pada sampel ini.',
    'Kecocokan di antara jalur yang memanggil model pada jawaban pertama mencapai ' +
      pairs.filter((p) => p.samePrompt).length +
      '/' +
      pairs.length +
      ' untuk prompt dan ' +
      pairs.filter((p) => p.sameOutput).length +
      '/' +
      pairs.length +
      ' untuk keluaran.',
    table(
      ['Soal', 'Keputusan V6', 'Lulus penilaian utama'],
      pairs.map((p) => {
        const row = rows.find((r) => r.task === p.task && r.arm === 'teohe6');
        if (!row) throw Error('Missing V6 trial');
        return [
          p.task,
          decision(row),
          groups
            .filter((g) => p.pass[g.arm])
            .map((g) => names[g.arm])
            .join(', ') || 'Tidak ada',
        ];
      }),
    ),
    '#### Pemeriksaan fungsi terpisah',
    table(
      ['Jalur', 'Phaser /4', 'QuixBugs /4', 'Lulus keduanya¹', 'Gugur²'],
      integration.groups.map((g) => [
        names[g.arm],
        g.js,
        g.py,
        g.both,
        g.dropped.join(', ') || 'Tidak ada',
      ]),
    ),
    '¹ Jumlah soal yang lulus penilaian utama sekaligus uji fungsi tambahan. ² Soal yang lulus penilaian utama namun gagal pemeriksaan fungsi. Diagnostik ini memakai jawaban yang sama dalam skenario lain tanpa umpan balik atau perubahan skor. SHA-256 log `' +
      checksum +
      '`.',
  ].join('\n\n');
  return {
    summary: { name, model, revision, setupMs, policy, checksum, ...analysis, integration },
    ledger,
    text,
  };
}

export async function v6Report() {
  const integration = integrationHash();
  const logs: Record<string, string> = {};
  const blocks = [];
  const slideRows = [];
  for (const key of Object.keys(frozen().profiles)) {
    const run = await readV6('data/v6/' + key + '.jsonl');
    if (run.key !== key || run.phase !== 'exploratory') throw Error('Unexpected V6 profile');
    logs[key] = run.checksum;
    const item = block(run);
    blocks.push(item);
    for (const g of item.summary.groups.filter((g) =>
      ['teohe4', 'teohe5', 'teohe6', 'local6'].includes(g.arm),
    ))
      slideRows.push([
        run.model.split('/')[1],
        names[g.arm],
        g.passed + '/' + g.n,
        g.calls,
        seconds(g.chargedMsPerPass),
        fmt(g.tokensPerPass),
      ]);
  }
  if (
    !isDeepStrictEqual(JSON.parse(readFileSync('data/v6/index.json', 'utf8')), {
      plan: fileHash(path),
      integration,
      logs,
    })
  )
    throw Error('V6 catalog changed');
  const studies = blocks.map((b) => b.summary);
  const slide = [
    '## V6 pada delapan kasus dari dua proyek',
    table(['Model', 'Metode', 'Lulus', 'Panggilan', 's/lulus', 'Token/lulus'], slideRows),
    'V6 lokal hanya mencari perbaikan dari kode awal. Kedua varian V6 menanggung biaya pemilihan kebijakan.',
  ].join('\n\n');
  const text = [
    '## V6 pada cuplikan Phaser dan QuixBugs',
    'Perbaikan satu ekspresi dengan tiga contoh awal dan tiga cek tambahan yang sama bagi semua strategi. Penilai akhir juga menguji delapan kasus privat. Tugas dan aturan dikunci sebelum pengukuran. Pemeriksaan fungsi tambahan disusun terpisah sebelum membaca skor. Rincian terdapat di `docs/adr/v6.md` dan `docs/adr/v6-integration.md`.',
    ...blocks.map((b) => b.text),
  ].join('\n\n');
  return {
    studies,
    ledger: blocks.flatMap((b) => b.ledger),
    slide,
    text,
    overview: chart(studies, names),
  };
}
