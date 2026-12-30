import { exercises } from '../problems.mts';
import { inspect } from '../sandbox.mts';
import { evolve, type Sample } from './evolve.mts';

export function calibrate() {
  const samples: Sample[] = exercises.flatMap((t) => {
    if (t.split === 'test') return [];
    return [
      {
        id: t.id,
        split: t.split,
        original: t.original,
        check: (patch: string) => inspect(t, patch) === '',
      },
    ];
  });
  return evolve(samples);
}
