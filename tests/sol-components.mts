// Optional upstream integration suite. Never read or execute the live Pi installation.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const upstream = resolve('.local/sol-check');
const revision = '9f549646f846df9a8c51980eaf0a399c31bc58d2';
const probe = join(import.meta.dirname, 'fixtures', 'sol-probe.mts');

test('offline SoL-Pi mechanisms, isolated and combined (synthetic events, no AI)', () => {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', upstream, ...args], { encoding: 'utf8', windowsHide: true }).trim();
  assert.equal(git('rev-parse', 'HEAD'), revision);
  assert.equal(git('status', '--porcelain'), '', 'Use a separate clean NVIDIA checkout');
  const pi: unknown = JSON.parse(
    readFileSync(
      join(upstream, 'node_modules', '@earendil-works', 'pi-coding-agent', 'package.json'),
      'utf8',
    ),
  );
  assert.ok(pi && typeof pi === 'object' && 'version' in pi && pi.version === '1.3.0');
  const root = mkdtempSync(join(tmpdir(), 'teohe-sol-probe-'));
  try {
    const output = execFileSync(
      process.execPath,
      [
        '--permission',
        `--allow-fs-read=${upstream}`,
        `--allow-fs-read=${probe}`,
        `--allow-fs-read=${root}`,
        `--allow-fs-write=${root}`,
        probe,
        upstream,
      ],
      {
        cwd: root,
        windowsHide: true,
        timeout: 60_000,
        encoding: 'utf8',
        env: {
          HOME: root,
          USERPROFILE: root,
          TMP: root,
          TEMP: root,
          TMPDIR: root,
          PI_OFFLINE: '1',
          PI_CODING_AGENT_DIR: root,
        },
      },
    );
    assert.deepEqual(output.trim().split(/\r?\n/), [
      'actionFusion',
      'observationPack',
      'evidencePreservingReducer',
      'onlineContextCompact',
      'combined',
    ]);
    console.log('SYNTHETIC', revision, output.trim().split(/\r?\n/).join(', '));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
