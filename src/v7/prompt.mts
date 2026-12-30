import { isDeepStrictEqual } from 'node:util';

export type Hints = Readonly<{ format: string; counterexample: string }>;
export type Trigger = 'initial' | keyof Hints;
export type Estimate = { input: number; rendered: string; systemStandalone: number };
export type Measure = (prompt: string) => Promise<Estimate>;

export function extra(hints: Hints, hybrid: boolean, signal: Trigger) {
  if (!hybrid || signal === 'initial') return undefined;
  if (!Object.hasOwn(hints, signal)) throw Error('Unknown hint');
  return hints[signal];
}

// The envelope is pinned by the frozen Pi worker and checked at both boundaries.
export function envelope(model: string, prompt: string) {
  return {
    model,
    messages: [
      {
        role: 'system',
        content:
          'You are evaluating a small code fix. Follow the user format. Return only your final answer.\n\n<model>\nYou are powered by the model ' +
          model +
          ' (provider: teohe-local).\n</model>\n\n<cwd>/workspace</cwd>',
      },
      { role: 'user', content: prompt },
    ],
    tools: [],
  };
}
export function validateTraffic(actual: unknown, model: string, prompt: string) {
  if (!isDeepStrictEqual(actual, envelope(model, prompt)))
    throw Error('Unexpected V7 wire messages');
}

export async function choose(
  base: string,
  hint: string | undefined,
  measure: Measure,
  limits: Readonly<{ context: number; maxOutput: number }>,
) {
  const variants = hint ? [base + '\n' + hint, base] : [base];
  for (const prompt of variants) {
    const estimate = await measure(prompt);
    if (!Number.isSafeInteger(estimate.input) || estimate.input < 1)
      throw Error('Invalid token count');
    if (estimate.input + limits.maxOutput <= limits.context)
      return { prompt, dropped: prompt === base && !!hint, estimate };
  }
  throw Error('context');
}
