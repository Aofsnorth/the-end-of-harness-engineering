import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { fileHash } from '../manifest.mts';

// Bound separately because these diagnostics were designed after the main run started.
export function diagnosticsHash() {
  const path = 'data/fresh-diagnostics.json';
  const sources = [
    'docs/adr/fresh-budget.md',
    'docs/adr/fresh-challenge.md',
    'src/fresh/delivery.mts',
    'src/fresh/challenge.mts',
  ];
  const expected = Object.fromEntries(sources.map((name) => [name, fileHash(name)]));
  if (!isDeepStrictEqual(JSON.parse(readFileSync(path, 'utf8')), expected))
    throw Error('Changed supplemental analysis');
  return fileHash(path);
}
