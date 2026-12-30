import { record } from '../bridge.mts';
import { inspect } from '../sandbox.mts';
import { findCase } from './grade.mts';
import { integrate, integrationHash } from './integration.mts';
import { readV6 } from './study.mts';
import { arms, type Arm } from './strategy.mts';
import type { V6Row } from './trial.mts';

export const names: Record<Arm, string> = {
  pi: 'Pi',
  retry4: 'Retry',
  formatRetry: 'Retry + format',
  teohe4: 'TEOHE v4',
  teohe5: 'TEOHE v5',
  local6: 'V6 lokal',
  teohe6: 'TEOHE v6',
};
const reason: Record<string, string> = {
  initial: 'perbaikan dari kode awal',
  edit: 'perbaikan setelah draf model',
  stalled: 'revisi berulang, kembali ke jawaban awal',
  rollback: 'kembali ke jawaban awal',
  raw: 'jawaban utuh',
  format: 'jawaban setelah pemformatan',
};
export function decision(row: V6Row) {
  const action = row.events.find((e) => e.kind === 'policy.decision')?.data;
  if (row.result.error) return row.result.error;
  if (!record(action) || typeof action.route !== 'string' || !Object.hasOwn(reason, action.route))
    throw Error('Missing V6 decision');
  return reason[action.route];
}
export function explain(rows: V6Row[], id: string) {
  const { task, source, guard, held } = findCase(id);
  const lines = [task.prompt, 'Sumber lokal ' + source];
  for (const arm of arms) {
    const choices = rows.filter((r) => r.task === id && r.arm === arm);
    if (choices.length !== 1) throw Error('Incomplete V6 pair');
    const row = choices[0];
    const { result: r } = row;
    lines.push(
      '',
      names[arm] +
        ' · ' +
        r.calls +
        ' panggilan · ' +
        r.checks +
        ' cek · ' +
        r.cached +
        ' hit cache',
    );
    for (const { kind, data } of row.events) {
      if (!record(data)) continue;
      if (kind === 'completion')
        lines.push('  Model ' + JSON.stringify(data.answer ?? data.failure));
      if (kind === 'check' && data.rejected)
        lines.push(
          '  Ditolak cek tambahan ' +
            JSON.stringify(data.answer) +
            ' · ' +
            JSON.stringify(data.feedback),
        );
      if (kind === 'policy.revision') lines.push('  Umpan balik ' + JSON.stringify(data.feedback));
    }
    if (arm === 'teohe6' || arm === 'local6') lines.push('  Jalur ' + decision(row));
    if (!r.error && !r.pass) {
      const detail = inspect(task, r.answer, r.dev ? held : [...task.examples, ...guard]);
      lines.push('  Gagal pada ' + (r.dev ? 'tes privat' : 'tes pengembangan') + ' · ' + detail);
    }
    const tokens = r.input === null || r.output === null ? 'NA' : r.input + r.output;
    lines.push(
      '  Akhir ' +
        JSON.stringify(r.answer) +
        ' · ' +
        (r.pass ? 'lulus' : 'gagal') +
        ' · ' +
        tokens +
        ' token · ' +
        r.ms +
        ' ms',
    );
  }
  return lines.join('\n');
}

export async function explainV6(args: string[]) {
  if (args.length !== 2) throw Error('explain-v6 <file.jsonl> <task>');
  const { model, rows, policy, setupMs } = await readV6(args[0]);
  console.log(
    model +
      ' · pemilihan kebijakan ' +
      setupMs +
      ' ms · ' +
      (policy.accept ? 'diterima' : 'rollback'),
  );
  console.log(policy.diff, '\n' + explain(rows, args[1]));
  integrationHash();
  const diagnostics = integrate(rows.filter((row) => row.task === args[1]));
  console.log('\nPemeriksaan fungsi tambahan, terpisah dari skor utama');
  for (const g of diagnostics.results)
    console.log(
      names[g.arm] +
        ' · ' +
        g.tests +
        ' skenario diperiksa · ' +
        (g.pass ? 'lulus' : 'gagal (' + g.reason + ')'),
    );
}
