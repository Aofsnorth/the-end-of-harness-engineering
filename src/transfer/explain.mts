import { record } from '../bridge.mts';
import { arms } from './protocol.mts';
import { transfer } from './problems.mts';
import { labels } from './report.mts';
import { readTransfer } from './study.mts';
import type { Row } from './trial.mts';

// Show the exact worker replies. Don't let control characters in model text affect the terminal.
const quote = (value: unknown) => JSON.stringify(value);
const verdict = (ok: boolean) => (ok ? 'lulus' : 'gagal');

function describe(row: Row) {
  const { arm, events, result } = row;
  const lines = ['', labels[arm]];
  let index = 0;
  let waitingForRaw = false;
  for (const { kind, data } of events) {
    if (!record(data)) continue;
    if (kind === 'completion') {
      index++;
      waitingForRaw = record(data.usage);
      lines.push('  ' + index + '. ' + quote(record(data.usage) ? data.usage.text : data.failure));
    } else if (kind === 'check' && waitingForRaw) {
      lines.push('     Tes publik ' + (data.feedback ? quote(data.feedback) : 'lulus'));
      waitingForRaw = false;
    } else if (kind === 'policy.repair.format') {
      lines.push(
        '     Setelah pemformatan ' + quote(data.candidate) + ' · ' + verdict(!!data.passed),
      );
    } else if (kind === 'policy.repair.result' && Number(data.attempts) > 0) {
      lines.push('  Pencarian menguji ' + data.attempts + ' kandidat dari ' + quote(data.seeds));
    }
  }
  lines.push(
    '  Jawaban akhir ' + quote(result.answer),
    '  Publik ' +
      verdict(result.dev) +
      ' · Nilai akhir ' +
      verdict(result.pass) +
      (result.error ? ' · Galat ' + result.error : ''),
    '  ' +
      result.calls +
      ' panggilan · ' +
      result.checks +
      ' pemeriksaan publik · ' +
      result.ms +
      ' ms',
  );
  return lines.join('\n');
}

export function explainTask(rows: Row[], id: string) {
  const task = transfer.find((t) => t.id === id);
  if (!task) throw Error('Pilih soal dari ' + transfer.map((t) => t.id).join(', '));
  const selected = rows.filter((r) => r.task === id);
  return [
    'Soal ' + id,
    task.prompt,
    ...arms.map((arm) => {
      const matches = selected.filter((r) => r.arm === arm);
      if (matches.length !== 1) throw Error('Incomplete or duplicate trace');
      return describe(matches[0]);
    }),
  ].join('\n');
}

export async function explainArchive(args: string[]) {
  if (args.length !== 2) throw Error('explain-transfer <file.jsonl> <task>');
  const { model, rows } = await readTransfer(args[0]);
  console.log('Rekaman terverifikasi · ' + model);
  console.log(explainTask(rows, args[1]));
}
