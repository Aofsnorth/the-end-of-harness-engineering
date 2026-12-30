import { alternatives, firstExpression } from '../transfer/expression.mts';
import { checkLimit } from '../transfer/strategies.mts';

export type PublicCheck = { answer: string; feedback: string };
type Evidence = { parent: string; drafts: string[]; checks: PublicCheck[] };

// This continuation receives only worker drafts and public observations.
// It cannot recover or even identify a patch that passes public but fails private tests.
export function resumeRepair(evidence: Evidence, check: (patch: string) => string) {
  const { parent, drafts, checks } = evidence;
  if (checks.length > checkLimit) throw Error('Invalid check ledger');
  const added: PublicCheck[] = [];
  const previous = { answer: parent, added };
  if (!drafts.length || checks.some((c) => !c.feedback)) return previous;
  const seeds = drafts.map(firstExpression).filter((s) => s !== null);
  const seen = new Set(checks.map((c) => c.answer.trim()));
  for (const answer of alternatives(seeds)) {
    if (checks.length + added.length >= checkLimit) break;
    if (seen.has(answer)) continue;
    seen.add(answer);
    const feedback = check(answer);
    added.push({ answer, feedback });
    if (!feedback) return { answer, added };
  }
  return previous;
}
