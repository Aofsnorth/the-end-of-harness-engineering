import { type Arm, arm } from './strategies.mts';
import { count, record } from './bridge.mts';
import { byId } from './problems.mts';
export const pilot = {
  arms: ['pi', 'sol', 'teohe', 'retry'],
  tasks: ['stock', 'sheets', 'cycle'],
  repeats: 3,
  seed: 1729,
} satisfies Design;
export type Design = { arms: Arm[]; tasks: string[]; repeats: number; seed: number };
export type Slot = { arm: Arm; task: string; rep: number };
export function random(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function design(x: unknown): Design {
  if (
    !record(x) ||
    !Array.isArray(x.arms) ||
    !x.arms.length ||
    !x.arms.every(arm) ||
    new Set(x.arms).size !== x.arms.length ||
    !Array.isArray(x.tasks) ||
    !x.tasks.length ||
    !x.tasks.every((id: unknown) => typeof id === 'string' && byId(id).split === 'development') ||
    new Set(x.tasks).size !== x.tasks.length ||
    !count(x.repeats) ||
    x.repeats < 1 ||
    x.repeats > 10 ||
    !count(x.seed)
  )
    throw Error('Invalid study design');
  return { arms: x.arms, tasks: x.tasks, repeats: x.repeats, seed: x.seed };
}
export function schedule(input: Design): Slot[] {
  const { arms, tasks, repeats, seed } = design(input);
  const rand = random(seed);
  const out: Slot[] = [];
  for (let rep = 1; rep <= repeats; rep++) {
    const block = tasks.flatMap((task) => arms.map((arm) => ({ task, arm, rep })));
    for (let i = block.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [block[i], block[j]] = [block[j], block[i]];
    }
    out.push(...block);
  }
  return out;
}
