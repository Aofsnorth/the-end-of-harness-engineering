import { tasks, prompt, parse, feedback, verify, shouldRetry } from './tasks.mts';
import type { Task } from './tasks.mts';
export const arms = ['pi', 'sol', 'teohe'] as const;
export type Arm = (typeof arms)[number];
export type Turn = {
  choice: string;
  tokens: number | null;
  ms: number;
  messages: number;
};
export type Trial = {
  task: string;
  rep: number;
  arm: Arm;
  requests: number;
  turns: Turn[];
  ms: number;
  error: 'pi-error' | 'timeout' | null;
  pass: boolean;
};
export type Inference = (
  arm: Arm,
  prompt: string,
  deadlineMs: number,
) => Promise<
  Omit<Turn, 'choice'> & {
    answer: string;
  }
>;
export async function executeTrial(
  task: Task,
  arm: Arm,
  rep: number,
  limitMs: number,
  infer: Inference,
  now: () => number,
): Promise<Trial> {
  const start = now();
  const remaining = () => Math.floor(limitMs - (now() - start));
  const turns: Turn[] = [];
  let error: Trial['error'] = null;
  let message = prompt(task);
  let requests = 0;
  try {
    for (;;) {
      if (remaining() <= 0) {
        error = 'timeout';
        break;
      }
      requests++;
      const { answer, ...usage } = await infer(arm, message, remaining());
      const choice = parse(answer);
      turns.push({ choice, ...usage });
      const reason = feedback(task, choice);
      if (!shouldRetry(arm, reason, turns.length, remaining())) break;
      message =
        prompt(task) +
        '\nDevelopment test feedback: ' +
        reason +
        '\nSelect a fix again. One letter only.';
    }
  } catch (e) {
    error = e instanceof Error && /timeout/i.test(e.message) ? 'timeout' : 'pi-error';
  }
  const ms = Math.round(now() - start);
  if (ms > limitMs) error = 'timeout';
  const pass = !error && verify(task, turns.at(-1)?.choice ?? '?');
  return { task: task.id, rep, arm, requests, turns, ms, error, pass };
}
export function summary(rows: Trial[]) {
  return arms.map((arm) => {
    const subset = rows.filter((r) => r.arm === arm);
    const totalMs = subset.reduce((s, r) => s + r.ms, 0);
    const passed = subset.filter((r) => r.pass).length;
    const missing =
      !subset.length ||
      subset.some((r) => r.error || !r.turns.length || r.turns.some((t) => t.tokens == null));
    return {
      arm,
      attempts: subset.length,
      passed,
      errors: subset.filter((r) => r.error).length,
      piInvocations: subset.reduce((s, r) => s + r.requests, 0),
      totalMs,
      msPerPass: passed ? Math.round(totalMs / passed) : null,
      tokens: missing
        ? null
        : subset.reduce((s, r) => s + r.turns.reduce((n, t) => n + (t.tokens ?? 0), 0), 0),
    };
  });
}
const isCount = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const record = (r: unknown): r is Record<string, unknown> => typeof r === 'object' && r !== null;
function validTrial(r: unknown): r is Trial {
  return (
    record(r) &&
    arms.some((a) => a === r.arm) &&
    isCount(r.rep) &&
    isCount(r.ms) &&
    isCount(r.requests) &&
    typeof r.task === 'string' &&
    typeof r.pass === 'boolean' &&
    (r.error === null || r.error === 'pi-error' || r.error === 'timeout') &&
    Array.isArray(r.turns) &&
    r.turns.length <= 2 &&
    r.turns.every(
      (t) =>
        record(t) &&
        typeof t.choice === 'string' &&
        /^[ABC?]$/.test(t.choice) &&
        isCount(t.ms) &&
        isCount(t.messages) &&
        (t.tokens === null || isCount(t.tokens)),
    )
  );
}
export function rescore(rows: unknown[], repeats: number) {
  if (
    !Number.isSafeInteger(repeats) ||
    repeats < 1 ||
    repeats > 10 ||
    rows.length !== tasks.length * arms.length * repeats
  )
    throw Error('Jumlah percobaan salah.');
  const ids = new Set<string>();
  const valid: Trial[] = [];
  for (const r of rows) {
    if (!validTrial(r)) throw Error('Skema percobaan tidak valid.');
    const task = tasks.find((t) => t.id === r.task);
    const id = JSON.stringify([r.task, r.arm, r.rep]);
    if (!task || ids.has(id) || r.rep < 1 || r.rep > repeats)
      throw Error('Data ganda atau tidak valid.');
    ids.add(id);
    const expected = !r.error && verify(task, r.turns.at(-1)?.choice ?? '?');
    if (expected !== r.pass) throw Error('Skor tidak cocok untuk ' + id);
    valid.push(r);
  }
  return summary(valid);
}
