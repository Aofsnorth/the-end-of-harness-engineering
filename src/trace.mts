import { isDeepStrictEqual } from 'node:util';
import { count, record } from './bridge.mts';

export type Event = { kind: string; data: unknown };
export class Tape {
  readonly events: Event[] = [];
  private index = 0;
  private readonly input?: unknown[];
  constructor(input?: unknown[]) {
    this.input = input;
  }
  get replay() {
    return this.input !== undefined;
  }
  sample(kind: string, value: unknown): unknown {
    if (!this.input) {
      this.events.push({ kind, data: value });
      return value;
    }
    const next = this.input[this.index++];
    if (!record(next) || next.kind !== kind || !('data' in next))
      throw Error('Trace order mismatch: ' + kind);
    this.events.push({ kind, data: next.data });
    return next.data;
  }
  record(kind: string, value: unknown) {
    const normalized = JSON.parse(JSON.stringify(value));
    if (!isDeepStrictEqual(this.sample(kind, normalized), normalized))
      throw Error('Trace mismatch: ' + kind);
  }
  done() {
    if (this.input && this.input.length !== this.index) throw Error('Trailing trace');
  }
}
export function stopwatch(tape: Tape) {
  const start = performance.now();
  let last = 0;
  return () => {
    const n = tape.sample('elapsed', Math.floor(performance.now() - start));
    if (!count(n) || n < last) throw Error('Invalid elapsed time');
    last = n;
    return n;
  };
}
