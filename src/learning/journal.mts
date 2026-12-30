import { isDeepStrictEqual } from 'node:util';
import { count, isMeasurement, record, type Provider } from '../bridge.mts';
import { defaults } from '../budget.mts';
import type { Context, Strategy } from '../contracts.mts';
import { run, session } from '../controller.mts';
import type { Exercise } from '../problems.mts';
import type { Event } from '../trace.mts';

export function same(observed: unknown, expected: unknown, label: string) {
  if (!isDeepStrictEqual(observed, expected)) throw new Error(`Learning replay mismatch: ${label}`);
}

type Trace = { id: string; events: Event[] };
type Source = { provider: Provider; append: (row: unknown) => void } | { rows: unknown[] };

// Count attempted provider dispatches, not successful completions alone.
function measure(traces: Trace[]) {
  let calls = 0;
  let measured = 0;
  let tokens = 0;
  for (const { events } of traces) {
    for (const { kind, data } of events) {
      if (kind === 'dispatch') calls++;
      if (kind === 'completion' && record(data) && isMeasurement(data.usage)) {
        measured++;
        tokens += data.usage.input + data.usage.output;
      }
    }
  }
  return { calls, tokens: measured === calls ? tokens : null, measuredTokens: tokens, usd: null };
}

/** Scope one journal to one plan. No filesystem, endpoint, or clock is needed to replay. */
export class Journal {
  private readonly source: Source;
  private readonly fixture: boolean;
  private cursor = 0;
  private readonly start = performance.now();
  private costs: Array<ReturnType<typeof measure> & { ms: number; error: string | null }> = [];
  constructor(source: Source, fixture: boolean) {
    this.source = source;
    this.fixture = fixture;
  }

  private next() {
    if ('provider' in this.source) return undefined;
    const row = this.source.rows[this.cursor];
    if (!record(row)) throw new Error('Missing learning record');
    return row;
  }

  append(row: unknown) {
    if ('provider' in this.source) this.source.append(row);
    else same(this.next(), row, `record ${this.cursor}`);
    this.cursor++;
  }

  private options(index: number) {
    const base = { sol: true, fixture: this.fixture };
    if ('provider' in this.source) return { ...base, provider: this.source.provider };
    const raw = this.next()?.traces;
    if (!Array.isArray(raw) || !record(raw[index]) || !Array.isArray(raw[index].events)) {
      throw new Error('Missing learning session');
    }
    return { ...base, events: raw[index].events as unknown[] };
  }

  private save(
    label: string,
    start: number,
    traces: Trace[],
    error: string | null,
    output: unknown,
  ) {
    const previous = this.next();
    const ms = previous ? previous.ms : Math.ceil(performance.now() - start);
    if (!count(ms)) throw new Error('Invalid learning duration');
    const cost = { ...measure(traces), ms, error };
    this.costs.push(cost);
    this.append({ label, traces, ...cost, output });
    return cost;
  }

  async develop<T>(
    label: string,
    tasks: readonly Exercise[],
    action: (contexts: Context[]) => Promise<T>,
  ) {
    if (!tasks.length || tasks.some((task) => task.split === 'test'))
      throw new Error('Development only');
    const start = performance.now();
    // One clock per participating task. Multi-task blocks share elapsed wall time,
    // so their clocks must never be added together.
    const entries = tasks.map((task, i) => session(task, this.options(i)));
    let error: string | null = null;
    let output: T | null = null;
    try {
      output = await action(entries.map(({ ctx }) => ctx));
      if (entries.some((entry) => entry.elapsed() > defaults.ms)) error = 'timeout';
    } catch (cause) {
      if (
        !(cause instanceof Error) ||
        !['provider', 'cancelled', 'timeout', 'budget', 'Insufficient team budget'].includes(
          cause.message,
        )
      )
        throw cause;
      error = cause.message;
    }
    for (const entry of entries) await entry.finish();
    const traces = entries.map((entry, i) => ({ id: tasks[i].id, events: entry.tape.events }));
    const result = error ? null : output;
    const cost = this.save(label, start, traces, error, result);
    return { result, cost };
  }

  async evaluate(label: string, task: Exercise, strategy: Strategy) {
    if (task.split !== 'development')
      throw new Error('A locked development evaluation is required');
    const start = performance.now();
    const outcome = await run(task, strategy, this.options(0));
    this.save(
      label,
      start,
      [{ id: task.id, events: outcome.events }],
      outcome.result.error,
      outcome.result,
    );
    // Deliberately no score return channel to the training procedure.
  }

  finish() {
    const stored = this.next()?.summary;
    const wallMs = record(stored) ? stored.wallMs : Math.ceil(performance.now() - this.start);
    if (!count(wallMs)) throw new Error('Invalid learning clock');
    const summary = {
      segments: this.costs.length,
      errors: this.costs.filter((row) => row.error !== null).length,
      calls: this.costs.reduce((sum, row) => sum + row.calls, 0),
      measuredTokens: this.costs.reduce((sum, row) => sum + row.measuredTokens, 0),
      completeUsage: this.costs.every((row) => row.tokens !== null),
      segmentMs: this.costs.reduce((sum, row) => sum + row.ms, 0),
      wallMs,
      usd: null,
    };
    if (summary.segmentMs > wallMs + summary.segments)
      throw new Error('Inconsistent learning clock');
    this.append({ summary });
    if ('rows' in this.source) same(this.source.rows.length, this.cursor, 'record count');
    return summary;
  }
}
