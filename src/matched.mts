import { isDeepStrictEqual } from 'node:util';
import { record } from './bridge.mts';
import type { Row } from './study.mts';

function history(row: Row) {
  const prompts: string[] = [];
  const answers: string[] = [];
  for (const { kind, data } of row.events) {
    if (!record(data)) continue;
    if (kind === 'dispatch' && typeof data.prompt === 'string') prompts.push(data.prompt);
    if (kind === 'completion' && typeof data.answer === 'string') answers.push(data.answer);
  }
  return { prompts, answers };
}

/** Compare only trials with the same task and repeat, regardless of randomized run order. */
export function matched(rows: Row[]) {
  const indexed = new Map(rows.map((r) => [[r.task, r.rep, r.arm].join('/'), r]));
  const active = rows.filter((r) => r.arm === 'templatePlain');
  if (!active.length || indexed.size !== rows.length || active.length * 3 !== rows.length)
    throw Error('Incomplete matched design');
  const pairs = active.map((row) => {
    const key = [row.task, row.rep, ''].join('/');
    const shadow = indexed.get(key + 'shadowPlain');
    const retry = indexed.get(key + 'retryPlain');
    if (!shadow || !retry) throw Error('Unpaired matched trial');
    const a = history(row),
      b = history(shadow),
      c = history(retry);
    const complete =
      !row.result.error &&
      !shadow.result.error &&
      !retry.result.error &&
      a.answers.length === 3 &&
      b.answers.length === 3 &&
      c.answers.length === 2;
    const same =
      complete &&
      isDeepStrictEqual(a.prompts.slice(0, 2), b.prompts.slice(0, 2)) &&
      isDeepStrictEqual(a.answers.slice(0, 2), b.answers.slice(0, 2)) &&
      a.prompts[0] === c.prompts[0] &&
      a.answers[0] === c.answers[0] &&
      b.prompts[2] === c.prompts[1] &&
      (a.prompts[2] === b.prompts[2] || a.prompts[2].startsWith(b.prompts[2] + '\n'));
    return {
      task: row.task,
      rep: row.rep,
      same,
      received: same && a.prompts[2] !== b.prompts[2],
      changed: same && a.answers[2] !== b.answers[2],
      delta: Number(row.result.pass) - Number(shadow.result.pass),
    };
  });
  return {
    pairs,
    aligned: pairs.filter((r) => r.same).length,
    exposed: pairs.filter((r) => r.received).length,
    changed: pairs.filter((r) => r.changed).length,
  };
}
