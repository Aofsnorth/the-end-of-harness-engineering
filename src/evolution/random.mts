/** A reproducible 32-bit linear congruential generator for experiments only.
 * Midpoints keep inverse CDF draws in the open interval (0, 1). */
export function randomStream(seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new Error('Expected an unsigned 32-bit seed');
  }
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 0.5) / 2 ** 32;
  };
}
