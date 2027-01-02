# ADR · Auditable harness evolution

English · [Bahasa Indonesia](evolution.id.md)

Local decision, version 0.2.0, 29 December 2026 WIB. Applies to expression repair tasks. The 2026 research references below are arXiv preprints with pinned versions. No weights, author code or benchmark data were copied.

## Student question

If the second answer is correct, what has actually been learned? In the `retry` control, the worker gets the development test results and may change its answer. In `teohe`, the proposer reads the development trace and then replaces one line of the program that determines how the next worker is called. The second worker receives the original task and the compiled policy. It does not receive the old answer at that step. If the policy orders a review, an additional checker receives the new draft.

For example, from the following initial program.

~~~text
solve direct
audit skip
~~~

The proposal `audit challenge # check boundaries` enables the additional checker call. The part after the hash sign is stored as the reason. The proposal `solve boundaries` adds an instruction to check boundary values. Tests check the change in calls and prompt. The audit cost is charged to the task.

## A3 and B3

* `src/evolution/policy.mts` validates the version, program contents and revision strategy. Four solving instructions are combined with two audit modes. Only replacement of one known line can be applied. This limited interpreter avoids executing model-proposed JavaScript in the controller process. Task answer expressions go through a separate checker. General TypeScript edits, package installation, shell access and evaluator changes are not provided. This is a partial adoption of A3.
* `trial.mts` and `adapt.mts` store the parent program, the proposal, the reason if any, the change, the rerun result and the decision. A drop in pass status triggers rollback. A tie in TEOHE keeps the parent. A malformed proposal is still followed by a rerun of the old program and cannot win selection by luck. If the controller stops a call because of a resource limit, the failure is still recorded and the original program is not mutated.
* `predeploy.mts` compares two proposer strategies on training data. The meta-evolver can restrict changes to the solving or audit instruction, or open both. A new strategy must raise the mean of the best results. The first improvement that turns a failure into a pass along the training order becomes the initial program candidate. This decision is order-sensitive. Final selection requires an increase in the validation mean without losing any previously passing task. This is a conservative rule for the pilot, not a noninferiority test.
* `withSnapshot` freezes a copy of the initial program for all future tasks. Only the policy code, revision number and proposer strategy are carried. Adaptation within one task does not write permanent state. To roll back a release, install the parent snapshot. The revision number is branch depth, so comparator identity must include the source and strategy.

Calls through the TypeScript API for separate training and for freezing results use a context from the controller. Do not give the test set to the training functions. The functions check ID and family collisions between groups. Split labels are filtered from the worker interface, so the caller remains responsible for the origin of the set.

~~~ts
import { predeploy, withSnapshot, trainProposer, withProposer } from './src/evolution/index.mts';
const frozen = await predeploy(training, validation);
const strategy = withSnapshot(frozen);
// Separate experiment with a new training context and budget.
const policy = await trainProposer(otherTraining, 1);
const learnedStrategy = withProposer(policy);
~~~

Calls for one TEOHE task total 3–5, and 4–6 for Sylph. One pradeploy phase runs every training and validation task twice plus one meta request on the first training context. Compare the cost of search and repeated evaluation with the benefit on new tasks. `cost.ms` and `budgetTokens` are the difference in the controller's remaining allowance. Reserved tokens can differ from consumption when usage data is unavailable. Money remains `null`. Do not add up nested recording costs that are already included in the total cost.

## Primary evidence and implementation limits

All five papers are marked [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) on their respective arXiv pages. A paper's license does not set the license of the authors' repository. Code and data licenses need to be checked separately before using the authors' artifacts.

| Primary source | Decision, comparator and limits |
|---|---|
| [Seong et al., SylphAI v3, §2–3, Algorithms 1–2 and §4](https://arxiv.org/html/2604.21003v3) | `sylph` adds a model diagnosis before revision, then compares two trials by success and, on a tie, by time. The development grader determines pass status. For the outer loop use `predeploy(train, validation, initialSnapshot, 'sylph')` and `withSnapshot(snapshot, 'sylph')`. The scope of blueprint changes is smaller than in the paper. The authors formulated a protocol and have not yet provided empirical results. Convergence curves and cross-task variance are still needed. |
| [Lee et al., Meta-Harness v1, §3 Algorithm 1, §4.3 and §5](https://arxiv.org/html/2603.28052v1) | `archive.mts` provides an index of two traces, a read selection made by the model and proposals from the selected evidence. Only development data of the active task enters. Compare `metaHarness` with `teohe`. The small archive is not yet equivalent to file-system search and dozens of candidates with Claude Code. The authors' TerminalBench-2 experiment used the same 89 tasks for searching and measuring. That result is limited for transfer to new tasks. |
| [Qian et al., ParetoSaddler v1, §4 equations 6–9, §5.1 and appendix A/L](https://arxiv.org/html/2611.02079v1) | `pareto.mts` takes three repeats per program. `screen` draws Dirichlet weights independently per task and program, uses the same weight for quality and cost within one repeat, then averages over tasks. `pareto` uses time in place of the unmeasurable money cost axis, with 10,000 draws using seed 1, support 0.7, a quality loss tolerance of 0.1 and no local limit on time increase. Savings or quality gains smaller than the numerical tolerance 10⁻¹² are ignored. If time is not positive, promotion is skipped. Answer selection uses the first execution of the selected program and protects earlier successes. `cheapest` separately picks the cheapest program above the validation quality threshold. There is no full AutoSaddler search, USD measurement or ClawMark and GAIA2 test yet. |
| [Zhou, Hierarchical Self-Improvement v1, §3.2–3.3 and §4.1–4.2](https://arxiv.org/html/2608.08466v1) | The task program, the proposer and the modifier of the proposer strategy have different authority. The controller and outer evaluator stay fixed. The paper uses five outer iterations and an 80-step limit with different reasoning across roles. TEOHE controls for equal effort and allows only one strategy revision per training. On NLE the authors report near-zero progress. Sparse feedback and model capability can limit the benefit. |
| [Zhang et al., Harness Learning v1, §4–5 and appendix F](https://arxiv.org/html/2609.35738v1) | `proposer.mts` trains a small proposer with two states, four actions and policy gradient. The solver model stays fixed. The default rate is 0.25 and there are three episodes per task. The required comparators include a uniform policy and `teohe`. The authors use GRPO on a language model, separate feedback questions from evaluation during training, and found that multi-step training is not consistently better. Here the proposer sees one success bit and uses the same development tests for reward. No language model weights are updated. |

The table update equation follows [Williams 1992, REINFORCE](https://people.cs.umass.edu/~barto/courses/cs687/williams92simple.pdf). On the row matching the parent outcome, add `rate × (child score − parent score) × (selected action indicator − action probability)` for every action. At evaluation, the table model is frozen and rejects training task IDs. If the highest probability ties, use the parent. The same result for every action can leave the table unable to learn at all. Report the number of effective updates.

### Why the retry control is required

[Wang et al. v4, §4](https://arxiv.org/html/2607.12227v4) found that simple search can outperform harness changes on Terminal-Bench 2.1. The split of 45 training tasks, 10 validation tasks and 34 test tasks gave a flat test mean. Differences in the number of attempts and in feedback can explain the score increase. Compare also against parallel sampling. [Lin et al. v2, §4](https://arxiv.org/html/2605.30621v2) separate the ability to propose changes from the ability to carry them out. Check the program line that changed, the prompt actually sent and the checker calls. The smallest proposer in that study was 9B, so its results cannot be applied directly to 1.7B.

## Verification and limitations

~~~powershell
pixi run --locked node --test "tests/evolution*.test.mts"
~~~

In the local check on 29 December 2026, 12 tests pass. `tests/evolution.test.mts` checks interpreter limits, parent recovery, repetition, evidence retrieval, numerical updates, bootstrap and validation separation. `tests/evolution-replay.test.mts` checks patches with Wasm execution, the real controller, replay without network, rejection of altered records and quota exhaustion. Model responses for all these tests are synthetic. Inference evidence must come from separate experiment logs.

A defense exercise the owner can run is to change one synthetic `solve boundaries` response into an instruction that does not exist in the language, predict the difference in `evolution.decision` events, then run the tests on a temporary copy. Explain why a second answer that happens to pass still does not prove a harness change. The local bootstrap only measures repeat variation on fixed tasks. Cross-task claims require new samples and intervals that resample tasks, including failures.
