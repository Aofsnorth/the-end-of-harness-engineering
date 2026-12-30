/** This small language has no expressions, loops, file operations or effectful extensions. */
const solve = {
  'solve direct': '',
  'solve boundaries': 'Silently check boundary values, empty input and off-by-one errors.',
  'solve invariant': 'Silently derive the invariant and check the result against it.',
  'solve types': 'Silently check input and return types, coercions and operator precedence.',
} as const;
const audits = ['audit skip', 'audit challenge'] as const;
export const blueprints = ['revise either', 'revise solve', 'revise audit'] as const;
export type Blueprint = (typeof blueprints)[number];
type Solve = keyof typeof solve;
type Audit = (typeof audits)[number];
export type Edit = Solve | Audit;
export interface Snapshot {
  readonly revision: number;
  readonly source: string;
  readonly blueprint: Blueprint;
}

export const initialSnapshot: Snapshot = Object.freeze({
  revision: 0,
  source: 'solve direct\naudit skip',
  blueprint: 'revise either',
});

function allowed<T extends string>(choices: readonly T[], value: unknown): value is T {
  return choices.some((choice) => choice === value);
}

function parse(source: string) {
  const [plan, audit, ...extra] = source.split('\n');
  if (!allowed(Object.keys(solve) as Solve[], plan) || !allowed(audits, audit) || extra.length) {
    throw new Error('Invalid policy source');
  }
  return { plan, audit };
}

export function readSnapshot(input: unknown): Snapshot {
  if (
    !input ||
    typeof input !== 'object' ||
    !('revision' in input) ||
    typeof input.revision !== 'number' ||
    !Number.isSafeInteger(input.revision) ||
    input.revision < 0 ||
    !('source' in input) ||
    typeof input.source !== 'string' ||
    !('blueprint' in input) ||
    !allowed(blueprints, input.blueprint)
  ) {
    throw new Error('Invalid policy snapshot');
  }
  const { revision, source, blueprint } = input;
  parse(source);
  return Object.freeze({ revision, source, blueprint });
}

export function compile(version: Snapshot) {
  const { plan, audit } = parse(version.source);
  return { instruction: solve[plan], challenge: audit === 'audit challenge' };
}

export function choices(version: Snapshot): Edit[] {
  const { plan, audit } = parse(version.source);
  const options: Edit[] = [];
  if (version.blueprint !== 'revise audit') {
    for (const row of Object.keys(solve) as Solve[]) if (row !== plan) options.push(row);
  }
  if (version.blueprint !== 'revise solve') {
    for (const row of audits) if (row !== audit) options.push(row);
  }
  return options;
}

/** Only the first exact instruction is executable. A comment never enters the interpreter. */
export function proposal<T extends string>(response: string, options: readonly T[]) {
  const [line, ...comment] = response.trim().split('#');
  const edit = line?.trim();
  if (!allowed(options, edit)) return null;
  return { edit, reason: comment.join('#').trim().slice(0, 256) || null };
}

export function apply(version: Snapshot, edit: Edit): Snapshot {
  if (!choices(version).includes(edit)) throw new Error('Edit violates blueprint');
  const rows = version.source.split('\n');
  rows[edit.startsWith('solve ') ? 0 : 1] = edit;
  return readSnapshot({ ...version, source: rows.join('\n'), revision: version.revision + 1 });
}

export function diff(parent: Snapshot, child: Snapshot): string {
  const lines = (v: Snapshot) => [...v.source.split('\n'), v.blueprint];
  const before = lines(parent);
  return lines(child)
    .map((line, i) => (line === before[i] ? '' : `-${before[i]}\n+${line}`))
    .filter(Boolean)
    .join('\n');
}
