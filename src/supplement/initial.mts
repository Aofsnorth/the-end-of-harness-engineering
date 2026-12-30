import { record } from '../bridge.mts';
import { gradeTransfer } from '../transfer/grade.mts';
import { transfer } from '../transfer/problems.mts';
import type { Row } from '../transfer/trial.mts';

/** Retrospective score of recorded first answers. No new calls or independent time estimates. */
export function initialAnswers(rows: Row[]) {
  const retry = rows.filter((r) => r.arm === 'retry4');
  if (retry.length !== transfer.length) throw Error('Incomplete first-answer cohort');
  const tasks = transfer.map((task) => {
    const row = retry.find((r) => r.task === task.id);
    if (!row) throw Error('Missing first answer');
    const first = row.events.find((e) => e.kind === 'completion')?.data;
    const measured = record(first) && typeof first.answer === 'string';
    const pass = measured && gradeTransfer(task, String(first.answer));
    return { task: task.id, measured, pass };
  });
  return {
    passed: tasks.filter((t) => t.pass).length,
    measured: tasks.filter((t) => t.measured).length,
    tasks,
  };
}
