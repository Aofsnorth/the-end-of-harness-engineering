export const catalog = ['readPublic', 'checkCandidate'] as const;
export type Tool = (typeof catalog)[number];

// These are controller capabilities, never advertised as native model tools.
export function toolSession(
  permissions: readonly Tool[],
  snippet: string,
  check: (answer: string) => string,
  record: (name: string, body: unknown) => void,
  limit: number,
) {
  const allowed = new Set(permissions);
  let left = limit;
  let closed = false;
  return {
    run(request: unknown) {
      if (closed || typeof request !== 'object' || request === null || !('tool' in request))
        throw Error('Invalid tool request');
      const tool = request.tool;
      if ((tool !== 'readPublic' && tool !== 'checkCandidate') || !allowed.has(tool))
        throw Error('Tool denied');
      const keys = Object.keys(request).sort().join(',');
      const answer = 'answer' in request ? request.answer : null;
      if (
        tool === 'readPublic'
          ? keys !== 'tool'
          : keys !== 'answer,tool' || typeof answer !== 'string' || answer.length > 4096
      )
        throw Error('Invalid tool arguments');
      if (left < 1) throw Error('budget');
      left--;
      const value =
        tool === 'checkCandidate' && typeof answer === 'string' ? check(answer) : snippet;
      record('controller', { tool, left, characters: value.length });
      return value;
    },
    close() {
      closed = true;
      allowed.clear();
    },
  };
}
