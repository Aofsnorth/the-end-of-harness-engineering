import { defaults } from '../budget.mts';
import type { Strategy } from '../contracts.mts';
import { predeploy, trainProposer, withProposer, withSnapshot } from '../evolution/index.mts';
import { byId, type Exercise } from '../problems.mts';
import {
  council,
  independent,
  learned,
  planning,
  runContinual,
  solo,
  targeted,
  trainRouter,
  type Mode,
  type Sample,
} from '../teams/index.mts';
import type { Journal } from './journal.mts';
import { stages, streamTask, type Path, type Plan } from './protocol.mts';

const compact = { solo, independent };
const expanded = { ...compact, planning, targeted, council };

async function measure(journal: Journal, label: string, task: Exercise, strategy: Strategy) {
  const { result, cost } = await journal.develop(label, [task], async ([ctx]) => {
    const answer = await strategy(ctx);
    return { solved: ctx.check(answer) === '' };
  });
  return { solved: result?.solved ?? false, valid: result !== null, calls: cost.calls };
}

async function route(journal: Journal, path: Path, task: Exercise) {
  const methods = path === 'router-full' ? expanded : compact;
  const samples: Sample[] = [];
  for (const [mode, strategy] of Object.entries(methods)) {
    const outcome = await measure(journal, `${path}.train.${mode}`, task, strategy);
    if (!outcome.valid) return null;
    samples.push({
      split: 'development',
      taskId: task.id,
      family: task.family,
      mode: mode as Mode,
      solved: outcome.solved,
      calls: outcome.calls,
      limit: defaults.calls,
    });
  }
  const router = trainRouter(samples);
  journal.append({ path, router });
  return learned(router);
}

async function continual(journal: Journal, path: Path) {
  const order = path === 'b4-reverse' ? [...stages].reverse() : stages;
  const evidence = await runContinual(
    order,
    compact,
    async (id, mode, strategy, phase) =>
      measure(journal, `${path}.${phase}.${mode}`, streamTask(id), strategy),
    { limit: defaults.calls, maxLoss: 0 },
  );
  journal.append({ path, evidence });
  return learned(evidence.router);
}

async function train(journal: Journal, plan: Plan, path: Path) {
  const problem = byId(plan.train);
  switch (path) {
    case 'router':
    case 'router-full':
      return route(journal, path, problem);
    case 'b4':
    case 'b4-reverse':
      return continual(journal, path);
    case 'b3': {
      const { result } = await journal.develop(
        path,
        [problem, byId(plan.validation)],
        async ([train, validation]) => predeploy([train], [validation]),
      );
      return result && withSnapshot(result);
    }
    case 'rl': {
      const { result } = await journal.develop(path, [problem], async (train) =>
        trainProposer(train, plan.seed, plan.episodes, plan.rate),
      );
      return result && withProposer(result);
    }
  }
}

export async function execute(journal: Journal, plan: Plan) {
  for (const path of plan.order) {
    const strategy = await train(journal, plan, path);
    if (strategy) await journal.evaluate(`${path}.frozen`, byId(plan.evaluation), strategy);
    else journal.append({ path, skipped: 'training failed' });
  }
  return journal.finish();
}
