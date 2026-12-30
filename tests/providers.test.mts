import assert from 'node:assert/strict';
import test from 'node:test';
import { disabledProviders, local, type Provider } from '../src/bridge.mts';
import { frontier } from '../src/frontier.mts';

test('all model adapters abort before any dispatch, all frontier capability gates stay closed', async () => {
  const providers: Provider[] = [local(1111), ...disabledProviders.map(frontier)];
  const signal = AbortSignal.abort();
  for (const provider of providers) {
    await assert.rejects(provider('test', false, 10, signal), { name: 'AbortError' });
  }
  for (const provider of providers.slice(1)) {
    await assert.rejects(provider('test', false, 10, new AbortController().signal), /disabled/);
  }
  assert.throws(() => frontier('another'), /Unknown/);
});
