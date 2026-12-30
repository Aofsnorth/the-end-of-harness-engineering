import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha } from '../manifest.mts';

const revision = '4257f44b0ff1181dedaedee6a447e133219fcebf';
const base = `https://raw.githubusercontent.com/jkoppel/QuixBugs/${revision}`;
const files = [
  {
    path: 'LICENSE',
    url: `${base}/LICENSE`,
    hash: '3bb03003929be645f6557a66fcb9820f527df7ce2b51b491405d233cb191d517',
  },
  {
    path: 'max_sublist_sum.py',
    url: `${base}/python_programs/max_sublist_sum.py`,
    hash: 'aab26d9f3984f177adcff110fe72de97e54c5f85ad476c38e49c949a873d85b5',
  },
] as const;

const directory = join('data', 'quix');
function verify(bytes: Buffer, item: (typeof files)[number]) {
  if (sha(bytes) !== item.hash) throw new Error(`QuixBugs checksum mismatch: ${item.path}`);
}

export function checkSources(root = directory) {
  for (const item of files) verify(readFileSync(join(root, item.path)), item);
  return { revision, files, license: 'MIT' };
}

// Only the two pinned files above can be requested. Never clone the solutions tree.
export async function restoreSources() {
  mkdirSync(directory, { recursive: true });
  for (const item of files) {
    const path = join(directory, item.path);
    if (existsSync(path)) {
      verify(readFileSync(path), item);
      continue;
    }
    const response = await fetch(item.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      throw new Error(`QuixBugs download failed: ${item.path} (${response.status})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    verify(bytes, item);
    writeFileSync(path, bytes, { flag: 'wx' });
  }
  return checkSources();
}
