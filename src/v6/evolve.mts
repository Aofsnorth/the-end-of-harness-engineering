import { compile, operators, patches } from './edits.mts';

export type Sample = {
  id: string;
  split: 'train' | 'development' | 'validation';
  original: string;
  check: (patch: string) => boolean;
};
type Result = { id: string; passed: boolean; checks: number; accepted: string | null };
export const parent = operators.join(' ');
export const initialChecks = 16;
function evaluate(samples: Sample[], program: string) {
  const order = compile(program);
  const rows: Result[] = samples.map((s) => {
    let checks = 0;
    for (const proposed of patches(s.original, order)) {
      if (checks >= initialChecks) break;
      checks++;
      if (s.check(proposed)) return { id: s.id, passed: true, checks, accepted: proposed };
    }
    return { id: s.id, passed: false, checks, accepted: null };
  });
  return {
    program,
    rows,
    passed: rows.filter((r) => r.passed).length,
    checks: rows.reduce((n, r) => n + r.checks, 0),
  };
}

type RecordOfRun = ReturnType<typeof evaluate>;
export function selectPolicy(before: RecordOfRun, after: RecordOfRun) {
  if (
    before.rows.length !== after.rows.length ||
    !before.rows.length ||
    before.rows.some((r, i) => after.rows[i].id !== r.id)
  )
    throw Error('Unpaired policy evidence');
  const regression = before.rows.some((r, i) => r.passed && !after.rows[i].passed);
  const accept =
    !regression &&
    after.passed >= before.passed &&
    after.checks <= before.checks &&
    (after.passed > before.passed || after.checks < before.checks);
  return { regression, accept, selected: accept ? after.program : before.program };
}

export function evolve(samples: Sample[]) {
  const train = samples.filter((s) => s.split === 'train' || s.split === 'development');
  const validation = samples.filter((s) => s.split === 'validation');
  if (
    !train.length ||
    !validation.length ||
    new Set(samples.map((s) => s.id)).size !== samples.length ||
    train.length + validation.length !== samples.length
  )
    throw Error('Training split violation');
  const archive = [
    parent,
    ...operators
      .slice(1)
      .map((first) => [first, ...operators.filter((op) => op !== first)].join(' ')),
  ].map((p) => evaluate(train, p));
  const proposal = archive.reduce((a, b) => (selectPolicy(a, b).accept ? b : a));
  const baseline = evaluate(validation, parent);
  const candidate = evaluate(validation, proposal.program);
  const decision = selectPolicy(baseline, candidate);
  return {
    parent,
    archive,
    proposal: proposal.program,
    diff: proposal.program === parent ? '' : '- ' + parent + '\n+ ' + proposal.program,
    validation: { baseline, candidate },
    ...decision,
  };
}
