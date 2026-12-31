import { readFileSync, writeFileSync } from 'node:fs';
import { address } from '../pi.mts';
import { record } from '../src/bridge.mts';
import { sha } from '../src/manifest.mts';
import { locked, study } from '../src/v8/design.mts';
import { live, replay } from '../src/v8/study.mts';

const key = process.env.NINEROUTER_KEY;
delete process.env.NINEROUTER_KEY;
const [mode, arg, ...rest] = process.argv.slice(2);
if (rest.length) throw Error('unexpected arguments');
if (mode === 'freeze' && !arg) {
  const digest = sha(JSON.stringify(study()));
  writeFileSync('data/v8/study.sha256', digest + '\n', { flag: 'wx' });
  console.log(digest);
} else if (mode === 'replay' && arg) {
  const { result } = await replay(arg);
  console.table(result.core);
  console.table(result.matched);
} else if (mode === 'local' && arg) {
  const port = Number(arg);
  const data = await fetch(address(port) + '/meta', {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  const meta: unknown = await data.json();
  const profile = JSON.parse(readFileSync('data/profiles/qwen-coder.json', 'utf8'));
  if (
    !data.ok ||
    !record(meta) ||
    typeof meta.model !== 'string' ||
    meta.model !== profile.model ||
    meta.revision !== profile.revision ||
    meta.device !== 'cpu' ||
    meta.maxOutput !== locked().maxOutput
  )
    throw Error('local-profile-mismatch');
  await live({ model: meta.model, port }, meta);
} else if (mode === 'api') {
  const plan = locked();
  if (!key || key.length < 8 || (arg && !plan.models.includes(arg)))
    throw Error('missing-key-or-unplanned-model');
  for (const model of arg ? [arg] : plan.models)
    await live({ model, port: plan.gatewayPort, key }, null);
} else throw Error('use freeze, local PORT, api [MODEL], replay ID');
