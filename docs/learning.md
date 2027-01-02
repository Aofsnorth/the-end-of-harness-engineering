# Learning before and during tasks

English · [Bahasa Indonesia](learning.id.md)

## Why are they separated?

If an agent fixes one answer after seeing a failed example, it may only solve that example. To test transfer, separate the tasks used for learning, the tasks used to select changes and the tasks where their effect is measured. The learning path uses three data roles. `distance` for training, `lower` for B3 validation and `stock` for demonstration after freezing. All of them are miniatures already known to the developers. There are no final results from this path.

### B3 and changes within a task

`learn live NAME b3` runs `predeploy`. Two proposer strategies are tried on the training data. The selected blueprint gets a recheck on validation. A change is kept only if the mean improves without losing any previous success. A snapshot is copied before each subsequent task. Within one task, the worker proposes an answer, development tests give a diagnosis, and the evolver chooses a change that can be checked. Within-task changes are reset when the task ends.

### B4 and changes across tasks

`b4` starts two development phases from empty memory. `b4-reverse` reverses the order and starts again. Both separate the first task of each phase, validation, old cases and probes that are only read for the report. Each phase records its decision before learning. Retained memory is available in the result journal. A new command does not automatically load old memory. Loss of ability is computed from the difference between the best previous value and the final value in each old-probe group. See `src/teams/continual.mts` and the [delegation ADR](adr/teams.md).

### C3 and team selection

`router` records success on development tests, the number of calls and the team limit for solo and two independent workers. The success estimate is smoothed so that one win does not give perfect probability. The value accounts for the fraction of quota used. PUCT search balances exploration and branches with good results. `router-full` adds planning, checking and Council delegation. The decision model is only a small table. One training task is not enough to prove that the router learns to generalize.

### RL proposer

`rl` changes table parameters with REINFORCE. The state shows whether the initial test passed or failed. The choice is a change to one instruction. If two choices have the same best weight, the model withholds the change. See the [evolution](adr/evolution.md) section. This training does not train an LLM with GRPO. A zero-valued update is a valid result when the reward equals the baseline.

## Demo order

Run after the server is live and the prerequisites in the [live guide](LIVE.md) are met.

```powershell
pixi run node cli.mts learn live demo-router router
pixi run node cli.mts learn replay logs/demo-router.jsonl
pixi run node cli.mts learn live demo-b3 b3
pixi run node cli.mts learn live demo-b4 b4
pixi run node cli.mts learn live demo-reverse b4-reverse
pixi run node cli.mts learn live demo-rl rl
```

Do not reuse result names. The `frozen` label marks measurements after the learning strategy is frozen. The time of each segment must not be counted twice if the clocks of two tasks overlap. The total work of proposers, verification and the model is still charged. Call limits apply per task context, and the B3 time limit starts when both contexts open. A training failure stops the evaluation that depends on it and is still recorded.

**Defense practice.** Inspect the first segment in the router archive. Show the variables available for learning. Find the `score` event, then check that only the frozen evaluation phase contains it. Explain why the B4 task order needs to be reversed and why a single-task win does not yet prove savings across tasks.
