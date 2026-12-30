import { createHash, randomUUID } from 'node:crypto';
import { linkSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { policy, type Policy, type Decision } from './policy.mts';

const schema = 'teohe-policy-1';
export type Snapshot = Readonly<{
  schema: typeof schema;
  profile: string;
  parent: string | null;
  policy: Policy;
  digest: string;
}>;

function validateDigest(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) throw Error('Invalid V7 digest');
}

function snapshot(profile: string, parent: string | null, selected: unknown): Snapshot {
  validateDigest(profile);
  if (parent !== null) validateDigest(parent);
  const data = { schema, profile, parent, policy: policy(selected) } as const;
  const digest = createHash('sha256').update(JSON.stringify(data)).digest('hex');
  return Object.freeze({ ...data, digest });
}

function checked(input: unknown, profile: string): Snapshot {
  if (!input || typeof input !== 'object' || !('parent' in input) || !('policy' in input))
    throw Error('Incomplete V7 checkpoint');
  if (input.parent !== null) validateDigest(input.parent);
  const expected = snapshot(profile, input.parent, input.policy);
  if (!isDeepStrictEqual(input, expected))
    throw Error('Wrong V7 profile, schema, content or digest');
  return expected;
}

// A proposal never installs a snapshot. The target must run its own validation.
export function transferProposal(
  input: unknown,
  sourceProfile: string,
  targetProfile: string,
): Policy {
  validateDigest(targetProfile);
  if (targetProfile === sourceProfile) throw Error('V7 transfer requires distinct profiles');
  return checked(input, sourceProfile).policy;
}

// The run root is controller-owned. Recheck ancestors before opening each slot
// so an accidental junction cannot silently route a profile into another run.
function folder(path: string, create = false) {
  const parent = dirname(path);
  if (parent !== path) folder(parent, create);
  if (create && !lstatSync(path, { throwIfNoEntry: false })) {
    try {
      mkdirSync(path, { mode: 0o700 });
    } catch (e) {
      if (!(e instanceof Error && 'code' in e && e.code === 'EEXIST')) throw e;
    }
  }
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error('Invalid V7 policy directory');
}

// A single parent has one immutable child slot. Link a completely flushed
// record into its slot with no overwrite. A crash before linking is invisible.
function publish(path: string, entry: Snapshot) {
  const tmp = join(dirname(path), randomUUID() + '.tmp');
  writeFileSync(tmp, JSON.stringify(entry) + '\n', { flag: 'wx', mode: 0o600, flush: true });
  try {
    linkSync(tmp, path);
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'EEXIST') throw Error('Stale V7 parent');
    throw e;
  } finally {
    unlinkSync(tmp);
  }
  return entry;
}

export class PolicyStore {
  private readonly profile: string;
  private readonly directory: string;

  constructor(directory: string, profile: string) {
    validateDigest(profile);
    this.profile = profile;
    this.directory = join(resolve(directory), profile);
    folder(this.directory, true);
  }

  private slot(parent: string | null) {
    folder(this.directory);
    return join(this.directory, (parent ?? 'genesis') + '.json');
  }

  private *history(): Generator<Snapshot> {
    let parent: string | null = null;
    while (true) {
      const path = this.slot(parent);
      const stat = lstatSync(path, { throwIfNoEntry: false });
      if (!stat) return;
      if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 1024)
        throw Error('Invalid V7 checkpoint file');
      const raw = readFileSync(path, 'utf8');
      const entry = checked(JSON.parse(raw), this.profile);
      if (entry.parent !== parent || raw !== JSON.stringify(entry) + '\n')
        throw Error('Invalid V7 history');
      yield entry;
      parent = entry.digest;
    }
  }

  current(): Snapshot | null {
    let last: Snapshot | null = null;
    for (const entry of this.history()) last = entry;
    return last;
  }

  load(digest: string): Snapshot {
    validateDigest(digest);
    for (const entry of this.history()) if (entry.digest === digest) return entry;
    throw Error('Unknown V7 snapshot');
  }

  initialize(parent: Policy): Snapshot {
    return publish(this.slot(null), snapshot(this.profile, null, parent));
  }

  private head(digest: string): Snapshot {
    const current = this.current();
    if (!current || digest !== current.digest) throw Error('Stale V7 parent');
    return current;
  }

  commit(parentDigest: string, decision: Decision): Snapshot {
    const parent = this.head(parentDigest);
    if (
      !isDeepStrictEqual(parent.policy, decision.parent) ||
      decision.accepted !== (decision.reason === 'improved') ||
      !isDeepStrictEqual(decision.selected, decision.accepted ? decision.candidate : parent.policy)
    )
      throw Error('V7 decision does not match parent or candidate');
    if (!decision.accepted) return parent;
    return publish(
      this.slot(parentDigest),
      snapshot(this.profile, parentDigest, decision.selected),
    );
  }

  // Do not rewind the head: a stale writer must still fail after a rollback.
  rollback(parentDigest: string, restoreDigest: string): Snapshot {
    this.head(parentDigest);
    if (parentDigest === restoreDigest) throw Error('V7 rollback requires a prior version');
    const previous = this.load(restoreDigest);
    return publish(this.slot(parentDigest), snapshot(this.profile, parentDigest, previous.policy));
  }
}
