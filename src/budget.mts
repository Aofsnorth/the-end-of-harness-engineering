export type Limits = {
  ms: number;
  reserveMs: number;
  calls: number;
  tokens: number;
  context: number;
};
export const defaults: Limits = Object.freeze({
  ms: 180000,
  reserveMs: 1500,
  calls: 24,
  tokens: 24 * 4096,
  context: 4096,
});
export class Budget {
  private available: number;
  private left: number;
  private active = 0;
  private readonly caps: Limits;
  private readonly elapsed: () => number;
  constructor(caps: Limits, elapsed: () => number) {
    if (
      !Object.values(caps).every((n) => Number.isSafeInteger(n) && n >= 0) ||
      !caps.context ||
      caps.reserveMs >= caps.ms
    )
      throw Error('Invalid limits');
    this.caps = { ...caps };
    this.elapsed = elapsed;
    this.available = caps.tokens;
    this.left = caps.calls;
  }
  remaining() {
    return {
      calls: this.left,
      ms: Math.max(0, this.caps.ms - this.caps.reserveMs - this.elapsed()),
      tokens: this.available,
      active: this.active,
    };
  }
  // Synchronous reservation before yielding to another Promise. An unknown cost retains its full debit.
  take() {
    const { context } = this.caps;
    if (this.left < 1 || this.available < context) throw Error('budget');
    this.available -= context;
    this.left--;
    this.active++;
    let finished = false;
    return (actual: number | null) => {
      if (finished) throw Error('Already released');
      finished = true;
      this.active--;
      if (actual === null) return;
      if (!Number.isSafeInteger(actual) || actual < 0 || actual > context)
        throw Error('Usage exceeds reservation');
      this.available += context - actual;
    };
  }
}
