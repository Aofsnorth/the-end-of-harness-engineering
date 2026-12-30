import { inspect, source } from '../sandbox.mts';
import { gradeTransfer } from '../transfer/grade.mts';
import { firstExpression } from '../transfer/expression.mts';
import { transfer } from '../transfer/problems.mts';
import type { Method } from './matrix.mts';
import type { Trial } from './study.mts';

export function failureBreakdown(rows: Trial[], methods: Method[]) {
  return methods.map((method) => {
    const count = { method, service: 0, truncatedService: 0, syntax: 0, public: 0, private: 0 };
    for (const row of rows) {
      if (row.method !== method || row.result.pass) continue;
      if (row.result.error) {
        count.service++;
        if (row.unreturned?.usage?.finish === 'length') count.truncatedService++;
      } else if (row.result.dev) {
        count.private++;
      } else {
        try {
          source(row.result.answer);
          count.public++;
        } catch {
          count.syntax++;
        }
      }
    }
    return count;
  });
}

export function formatAnalysis(rows: Trial[], methods: Method[]) {
  return methods.map((method) => {
    const selected = rows.filter((r) => r.method === method);
    if (selected.length !== transfer.length || selected.some((r) => r.result.calls > 1))
      throw Error('Expected one response per task');
    const restored: string[] = [];
    for (const task of transfer) {
      const row = selected.find((r) => r.task === task.id);
      if (!row) throw Error('Missing response');
      const { error, answer, pass } = row.result;
      if (error || pass || !inspect(task, answer)) continue;
      const candidate = firstExpression(answer);
      if (
        candidate &&
        candidate !== answer &&
        !inspect(task, candidate) &&
        gradeTransfer(task, candidate)
      )
        restored.push(task.id);
    }
    const original = selected.filter((r) => r.result.pass).length;
    return { method, original, restored, formatted: original + restored.length };
  });
}
