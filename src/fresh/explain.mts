import { record } from '../bridge.mts';
import { fresh } from './problems.mts';
import { labels } from './report.mts';
import { arms } from './strategy.mts';
import { readFresh } from './study.mts';
import type { FreshRow } from './trial.mts';

const verdict = (pass: boolean) => (pass ? 'lulus' : 'gagal');
const routes = new Map([
  ['unique', 'satu kandidat lolos, lewati model'],
  ['ambiguous', 'beberapa kandidat lolos, gunakan model'],
  ['none', 'tidak ada yang lolos, gunakan model'],
  ['incomplete', 'pencarian belum lengkap, gunakan model'],
  ['unavailable', 'ekspresi awal tidak tersedia, gunakan model'],
]);

function route(row: FreshRow) {
  const event = row.events.find((e) => e.kind === 'policy.screen')?.data;
  if (!record(event) || !routes.has(String(event.route))) throw Error('Missing v5 decision');
  return (
    'Pemeriksaan awal v5 menguji ' +
    event.attempts +
    ' kandidat. Keputusan awal ' +
    JSON.stringify(routes.get(String(event.route))) +
    '.'
  );
}

export function explainFresh(rows: FreshRow[], task: string) {
  const question = fresh.find((t) => t.id === task);
  if (!question) throw Error('Pilih soal dari ' + fresh.map((t) => t.id).join(', '));
  const selected = rows.filter((r) => r.task === task);
  const entries = arms.map((arm) => {
    const items = selected.filter((r) => r.arm === arm);
    if (items.length !== 1) throw Error('Unpaired task');
    return items[0];
  });
  const v5 = entries.find((r) => r.arm === 'teohe5');
  if (!v5) throw Error('Missing v5');
  const lines = [question.prompt, '', route(v5)];
  for (const { arm, result: r, events } of entries) {
    const tokens = r.input === null || r.output === null ? 'NA' : r.input + r.output;
    lines.push(
      '',
      labels[arm] + ' · ' + r.calls + ' panggilan · ' + tokens + ' token · ' + r.ms + ' ms',
    );
    for (const { kind, data } of events) {
      if (!record(data)) continue;
      if (kind === 'completion')
        lines.push('  Model ' + JSON.stringify(data.answer ?? data.failure));
      if (kind === 'policy.repair.format')
        lines.push('  Ekspresi ' + JSON.stringify(data.candidate));
    }
    lines.push(
      '  Akhir ' +
        JSON.stringify(r.answer) +
        ' · publik ' +
        verdict(r.dev) +
        ' · penilaian akhir ' +
        verdict(r.pass) +
        (r.error ? ' · ' + r.error : ''),
    );
  }
  return lines.join('\n');
}

export async function explainArchive(args: string[]) {
  if (args.length !== 2) throw Error('explain-fresh <file.jsonl> <task>');
  const { profile, rows } = await readFresh(args[0]);
  console.log(profile.model, '\n' + explainFresh(rows, args[1]));
}
