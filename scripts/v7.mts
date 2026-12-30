import { existsSync } from 'node:fs';
import { design, planFor } from '../src/v7/protocol.mts';
import { live, replay } from '../src/v7/study.mts';

const [cmd, ...args] = process.argv.slice(2);
const usage = 'v7 doctor | plan|freeze --config data/v7/name.json | replay --run-id ID';
function argument(key: string) {
  if (args.length !== 2 || args[0] !== key) throw Error(usage);
  return args[1];
}
if (cmd === 'replay') {
  const { summary, errors, calls } = await replay(argument('--run-id'));
  console.log(JSON.stringify({ ...summary, errors, calls }));
} else if (cmd === 'run') {
  const [key, id, port, flag, file] = args;
  if (flag !== '--config' || args.length !== 5) throw Error(usage);
  await live(planFor(file), key, id, Number(port));
} else if (['doctor', 'plan', 'freeze'].includes(cmd)) {
  const file = cmd === 'doctor' && !args.length ? 'data/v7/smoke.json' : argument('--config');
  const plan =
    cmd === 'freeze' ? planFor(file, true) : cmd === 'doctor' ? planFor(file) : design(file);
  const trials = plan.order.length;
  console.log(
    JSON.stringify(
      {
        config: file,
        profiles: plan.config.profiles,
        trialsPerModel: trials,
        maxCallsPerModel: trials * plan.limits.calls,
        maxTokensPerModel: trials * plan.limits.tokens,
        maxTrialMinutesPerModel: (trials * plan.limits.ms) / 60000,
        estimateMinutes: null,
        context: plan.limits.context,
        piInstalled: existsSync(
          'live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js',
        ),
        frozen: cmd !== 'plan',
        tools: plan.config.tools,
      },
      null,
      2,
    ),
  );
} else throw Error(usage);
