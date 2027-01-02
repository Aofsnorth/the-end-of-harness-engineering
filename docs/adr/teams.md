# Delegation, team selection and cross-task memory

English · [Bahasa Indonesia](teams.id.md)

TEOHE 0.2.0 decision, 29 December 2026. This module tests C3 and B4 on single JavaScript expression repair tasks. The code, tests and experiment limits are detailed below. The cited study results belong to their respective authors.

## When is an additional team member useful?

Suppose one worker mishandles negative stock. A planner can remind it of the lower bound before the worker writes code. A reviewer can find the same case afterwards. Running both adds time and tokens. To distinguish the causes of a repair, we need to test each stage separately on the same task and team limit.

| Strategy | Flow | Model calls if all stages pass immediately |
|---|---|---:|
| `solo` | One worker answers | 1 |
| `planning` | Two planners work in parallel, the worker merges the plans | 3 |
| `independent` | Two workers produce their own proposals. Fixed order breaks ties after development tests | 2 |
| `targeted` | Worker, independent reviewer, development tests. The debugger may revise once if there are findings and budget is available | 2 |
| `council` | Researcher, mentor, coordinator, worker, integrator and three check rounds | 12 |

These numbers come from the flow structure in [delegation.mts](../../src/teams/delegation.mts) and [council.mts](../../src/teams/council.mts). This is a design count. Time, tokens, energy and success rate require separate measurement. If the `targeted` revision breaks a candidate that previously passed the development tests, the original candidate is used again.

### The project owner's Council

1. Two researchers read the same reference copy in parallel without network. The coordinator only receives summaries. Three mentors check logic, syntax limits and the validation plan in parallel before the coordinator summarizes them.
2. The implementation worker and the boundary-case analyst work in parallel. The integrator waits for both and then proposes one expression.
3. The reviewer receives the task and candidate in a new context. Only a `CLEAN` response with an optional period or exclamation mark indicates approval. The tester, a deterministic `ctx.check` checker, runs the development cases if the reviewer approves. Private grading stays outside the flow.
4. Every finding resets the clean count to zero. The debugger receives the problem, repairs the proposal, and then the reviewer checks again. `council.round` stores findings and counts. `council.stop` distinguishes three clean rounds from budget exhaustion within a cycle. Provider or reservation failures are propagated to the controller.

`Promise.allSettled` waits for all work that has started, including when one fails. The controller still holds the resource reservations. Parallelism here means tasks do not logically wait for each other. A GPU server with one slot may still process them in turn. A reviewer with the same weights and deterministic decoding may repeat the same opinion. Three approvals do not prove general correctness.

## C3 with development data

[router.mts](../../src/teams/router.mts) provides a `rule` control that chooses targeted verification when three calls are available, then uses solo for a smaller budget. The learned choice is obtained through `learned(trainRouter(samples))`. Each sample comes from development results measured with the model, configuration and budget controlled by the caller.

For each task-family and mode pair, the estimated pass probability is `(1 + successes) / (2 + attempts)`. These two pseudo initial observations dampen the effect of a single win. The mode value reduces that probability by `0.2 × mean(calls / limit)`. The 0.2 coefficient is a local design choice that must be frozen before evaluation. Using calls as a cost proxy can mislead if each role's context has a different length. Separate token, second and rupiah measurements when reporting.

MCTS search uses PUCT with a constant of 2.5 and 64 simulations. The root chooses solo or delegation. The delegation branch chooses planning, independent implementation, verification or Council. Empirical probabilities set the prior, with the delegation prior coming from the best probability in its group. The measured values summarized above are evaluated at the leaves. The most visits select the path. Only the selected flow calls the model. `team.search` records the evidence origin, visits and mode. A new family uses pooled data. Without sufficient evidence for any flow, choose solo if available.

The comparison protocol locks the snapshot, model, effort and total limit, randomizes strategy order, then pairs per-task results with the `rule` control. Include search computation time and sample formation cost in total cost. Tests check the decision paths. Superiority over the control is still a hypothesis. The small tree also allows a simple baseline that directly selects the maximum value.

## B4 with regression checks

[continual.mts](../../src/teams/continual.mts) separates four identity groups at each stage. `runContinual(stages, strategies, evaluate, options)` asks the caller to provide a new context, cost accounting and budget enforcement for each execution.

1. The first trial value for `development` uses the active policy. After that, test other modes and form a candidate from the old memory plus that experience.
2. Rerun the parent and the candidate on `validation` and the `anchor` cases from previous stages. Accept if all related results are valid, the choice actually changes on validation, at least one additional case succeeds and the loss of anchor cases is within the default `maxLoss` of zero. If it fails, the old router reference stays active. Rejected experience is still recorded in the history.
3. Run `probe` for all stages already passed. The results only go into the report. The amount of forgetting is computed from the mean difference between the best score and the current score for each old stage on a 0–1 scale. One stage yields `null`. Repeat a different order with new state so that the order effect is visible.

Final tests are not accepted as a learning source. Identities must be unique throughout the stream. The router rejects tasks with IDs already in the training memory. Dataset owners still need to audit family or repository separation and content similarity between cases. Label checks do not authenticate data origin. The result snapshot can be saved as JSON by the controller, then the capability map is rebuilt with `trainRouter(snapshot.memory)`. Session changes require explicit storage.

## Primary evidence and adoption limits

| Manuscript read | Implications and limitations |
|---|---|
| [Samway et al., Teams v1, §§2–7 and C.13](https://arxiv.org/html/2610.17471v1) | The authors found high value in planning on ProgramBench and implementation on Commit0-Lite. Their budgets differ across configurations. TEOHE uses the same total-cap control and separates P/I/V on one expression. Council comes from the owner's specification. |
| [Sagar et al., SHIFT v1, §3 and appendices A–B](https://arxiv.org/html/2610.04137v1) | The authors optimize graphs using a policy and value with LoRA and execution data. TEOHE adapts PUCT to a small tree with tabular estimates. LoRA training, free graph construction, worker-count variation and tool optimization remain open. Learned greedy approaches the search accuracy in the original study. |
| [Zhao et al., Pairing Matters v1, §§II–VI](https://arxiv.org/pdf/2610.32131v1) | Six harnesses and three models on 100 SWE-bench Verified cases show ranking changes between models. One trial per cell and different additional limits constrain inference. Record all calls including failures and compare per model-harness pair. The owner's matrix is smaller. |
| [Krentsel et al., Exo v1, §§3–5 and appendix A](https://arxiv.org/pdf/2611.00463v1) | Save decisions and separate controller authority from policy. Revision access gives limited benefit in the authors' small-model trials. A debugger repairing one answer does not change the harness source. The team module limits persistent revision to the router configuration. |
| [Kang et al., HCL v2, §3, appendices B–C, equation 11](https://arxiv.org/html/2608.19013v2) | TEOHE keeps a fixed task interface, result memory, capability map and mode selection. One candidate per stage is tested against pre-specified anchors. The authors also change prompts and skills and select anchors with a model. Keeping all anchors still allows ability loss on probes. |

The Teams, SHIFT and Exo manuscripts use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Pairing Matters and HCL use the [arXiv distribution license](https://arxiv.org/licenses/nonexclusive-distrib/1.0/license.html). The code references checked are [Exo c5c1963](https://github.com/exoharness/exo/tree/c5c1963a3445417e64938c139da88edd9154075d) under MIT, [HCL 692abf1](https://github.com/RL-MIND/Harness-Continual-Learning/tree/692abf122fb2bbdb52ec717c852b78819bcae537) under MIT for the core, and [Pairing Matters 622a109](https://github.com/lisazhao-gz/pairing-matters/blob/622a1098e001e0e66322da192222ee3321e03e42/LICENSE) under MIT for scripts and CC BY 4.0 for data within the authors' rights. Third-party code and datasets follow their respective licenses. The TEOHE implementation is written separately from those repositories.

## Evidence and how to cancel

After `pixi install --locked` and `pixi run deps`, run the following command from the project root.

```powershell
pixi run node --test "tests/teams*.test.mts"
```

On 29 December 2026, 13 tests passed on Pixi's Node on Windows. The [orchestration test](../../tests/teams.test.mts) uses synthetic answers, including one integration with real QuickJS execution. The `stock` test proves that the initial expression fails, the error reaches the debugger and the repair passes three times. The [sequential tests](../../tests/teams-continual.test.mts) check order, isolation, cancellation, accounting and forgetting on synthetic scenarios. This evidence does not yet measure AI performance. Model-backed comparisons on cross-family data and replication of the authors' studies are still needed.

If team cost exceeds the cap, accounting is incomplete or there is any indication of leakage, stop using the snapshot, save the trace, then rerun the solo control or the old router from a clean state. A defense exercise to try is comparing two calls with `maxLoss` of zero and one on the B4 tests. Explain why fixing one new case can sacrifice an old case.
