import { record } from '../bridge.mts';
import { inspect } from '../sandbox.mts';
import { challengeCases } from './challenge.mts';
import { gradeFresh } from './grade.mts';
import { fresh } from './problems.mts';
import { resumeRepair, type PublicCheck } from './residual.mts';
import type { FreshRow } from './trial.mts';

// Called only after a complete, verified replay. No changes to the measured rows.
function extend(row: FreshRow) {
  const exercise = fresh.find((t) => t.id === row.task);
  if (!exercise) throw Error('Unknown task');
  const drafts: string[] = [];
  const checks: PublicCheck[] = [];
  for (const { kind, data } of row.events) {
    if (!record(data)) continue;
    if (kind === 'completion' && typeof data.answer === 'string') drafts.push(data.answer);
    if (kind === 'check' && typeof data.answer === 'string' && typeof data.feedback === 'string')
      checks.push({ answer: data.answer, feedback: data.feedback });
  }
  const r = row.result;
  if (checks.length !== r.checks || (!r.error && drafts.length !== r.calls))
    throw Error('Incomplete public history');
  const step = r.error
    ? { answer: r.answer, added: [] }
    : resumeRepair({ parent: r.answer, drafts, checks }, (patch) => inspect(exercise, patch));
  const pass = !r.error && gradeFresh(exercise, step.answer);
  if (r.pass && !pass) throw Error('Continuation touched a passing answer');
  const extraFailure = pass ? inspect(exercise, step.answer, challengeCases(row.task)) : null;
  return {
    task: row.task,
    original: r.pass,
    pass,
    answer: step.answer,
    added: step.added,
    checks: checks.length + step.added.length,
    extraFailure: extraFailure || null,
  };
}

export function residualAnalysis(rows: FreshRow[]) {
  const cases = rows.filter((r) => r.arm === 'teohe5').map(extend);
  if (cases.length !== fresh.length || new Set(cases.map((c) => c.task)).size !== fresh.length)
    throw Error('Incomplete v5 observations');
  return {
    phase: 'offline-post-hoc',
    passed: cases.filter((c) => c.pass).length,
    recovered: cases.filter((c) => !c.original && c.pass).map((c) => c.task),
    added: cases.reduce((n, c) => n + c.added.length, 0),
    extraFailures: cases.filter((c) => c.extraFailure).length,
    ms: null,
    cases,
  };
}
