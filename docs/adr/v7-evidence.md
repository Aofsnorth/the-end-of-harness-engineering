# V7 · From primary evidence to testing

English · [Bahasa Indonesia](v7-evidence.id.md)

Method decision, 30 December 2026. The changes to be tested are selecting the local search quota before calling the model and adding instructions as needed. Both can change time and the number of calls. A token reduction alone does not yet prove savings in time or money.

## Questions that can be answered

On the same profiles and tasks, compare strategies in pairs. Freeze the task list, profiles, limits and order before inference. Separate development for proposing, validation for selecting and evaluation for reporting. The eight old V6 tasks are already known to the researchers. Reusing them gives an exploratory regression test. Generalization requires other samples not used in development.

| Planned comparison | What can be learned | Checks that can invalidate the interpretation |
|---|---|---|
| `pi`, `retry4` and `formatRetry` | Contribution of revision opportunities and format repair | Quotas, public examples and recorded failures must be equivalent. One Pi call and several revisions use different actual work. |
| `local6` and `teohe6` | How far search with local rules alone can solve the task | Check differences in candidate allocation and model calls. Do not attribute answers already found locally to the AI. |
| `teohe6` and `v7Core` | Changes from the execution path and the V7 base policy | Match the baseline trace with the V6 protocol. If several changes are present, call this result a system comparison. |
| `v7Core` and `v7Hybrid` | Effect of conditional instructions on the same profile, quota and tools | If the trigger never activates, record zero exposure. Check outgoing messages and the template actually received. |
| `v7Hybrid` and `teohe7` | Value of policy selection from validation data | Check whether the quota actually changes. If the candidate is rejected, report search cost even if the policy returns to the same value. |
| `teohe6` and `teohe7` | Main comparison of quality, time and tokens per solution | Include preparation cost, failed attempts and service failures. Compare durations from the same paired run. |

The rule in [policy.mts](../../src/v7/policy.mts) proposes a larger option if at least half of the development observations require the model and the full data. For example, 16 to 32 means trying more small changes before the first call. The total repair limit still applies. This is an engineering hypothesis. Additional checks can waste time or consume the chance to repair the model draft. The [decision tests](../../tests/v7-policy.test.mts) use synthetic observations to check regression rejection and parent selection when evidence is insufficient. Only audited inference results can show the actual impact.

## The thirteen manuscripts reviewed

The following links point to the arXiv primary versions checked at the cited sections. All are treated as preprints. The evidence column shows the check points in the repository, including experiments **before V7**. The status “control” means a role in the design. “Extension” requires a separate study. There is no assessment that the authors' 13 experiments have been replicated.

### Measurement and selection

| Source and method | Existing local evidence | V7 treatment and application limits |
|---|---|---|
| [Pairing Matters v1, §II, V–VI](https://arxiv.org/pdf/2610.32131v1) crosses models with harnesses and measures tokens per completion | [V6 plan](../../data/v6/plan.json) and [profile tests](../../tests/v6-policy.test.mts) bind the model and order | **Control.** Keep every pair, including failures. Compare V7 against V6 differences per profile on shared tasks. If the engine or precision also changes, cross-profile results include the effect of that configuration. |
| [HarnessTax v1, §3–4, 6](https://arxiv.org/html/2612.05657v1) separates the cost and pass impact, including prefixes, accumulated context and number of turns | [Message audit](../../scripts/audit_prompts.py) and [isolation tests](../../tests/test_prompt_isolation.py) check the payload and old input counts | **Adaptation.** Measure core versus added messages in the full template, count all roles and output once. Removing fragments and recomputing length is a simulation. A second generation is needed to measure the impact on solutions. |
| [ParetoSaddler v1, §4, equations 6–9](https://arxiv.org/html/2611.02079v1) repeats executions per task and uses Bayesian bootstrap to screen proposals before final selection | [Pareto module](../../src/evolution/pareto.mts), [evolution tests](../../tests/evolution.test.mts) | **Limited adaptation.** V7 selection uses paired validation, cost tolerance and a ban on losing parent solutions. One observation per task is not enough to mimic the authors' repetition distribution. Add failed candidate cost to the initial investment. |
| [BATS v2, §3–4](https://arxiv.org/html/2511.17006v2) gives the model budget signals so it can plan and verify | [Controller reservations](../../src/budget.mts) and [cancellation tests](../../tests/controller.test.mts) | **Control and extension.** Enforce limits from outside. A separate experiment can show or hide the remaining quota under the same limit. Count notification tokens and verification calls. Reservations alone do not test BATS planning. |

### Adaptation, memory separation and validation

| Source and method | Existing local evidence | V7 treatment and application limits |
|---|---|---|
| [SylphAI v3, §2–3](https://arxiv.org/html/2604.21003v3) changes the harness within one task and changes how evolution happens across tasks | [Adaptation](../../src/evolution/adapt.mts), [diagnosis tests](../../tests/evolution.test.mts) | **Extension.** Distinguish the cost of fixing one answer from the cost of changing rules for the next task. Test the number of iterations to target and cross-task variation. Selecting one parameter does not yet test two levels of optimization. |
| [Meta-Harness v1, §3](https://arxiv.org/html/2603.28052v1) gives the proposer selective access to artifacts and old traces | [Development archive](../../src/evolution/archive.mts), [archive tests](../../tests/evolution.test.mts) | **Limited adaptation.** Record the origin of observations and proposer decisions. Compare access to compact counters with limited access to development traces, including reading cost. Selection from counters does not yet test trace retrieval by the model. |
| [Harness Learning v1, §4.1–4.3](https://arxiv.org/html/2609.35738v1) distinguishes feedback material, selection and evaluation and trains the proposer | [Old proposer](../../src/evolution/proposer.mts), [separation tests](../../tests/learning.test.mts) | **Data-separation control.** Keep private grading outside the proposer. Training a proposer model requires its own path and training cost. Local quota selection does not prove RL training. |
| [Exo v1, §3.2, 4.1–4.2](https://arxiv.org/html/2611.00463v1) separates protected mechanisms from replaceable policy and keeps history | [Policy editor](../../src/policy-edit.mts), [controller tests](../../tests/controller.test.mts) | **Limited adaptation.** V7 proposals may only replace allowed values. Reject extra fields, record the parent, delta, validation cost and decision to return to the parent. General code editing ability in the sandbox needs separate isolation evidence. |
| [Harness Continual Learning v2, §3.1–3.3](https://arxiv.org/html/2608.19013v2) screens candidates with validation and historical examples to limit forgetting | [Old memory](../../src/teams/continual.mts), [order tests](../../tests/teams-continual.test.mts) | **B4 extension.** Score tasks before learning from them. Run forward and reverse orders from an empty state, measure loss of old successes and retest cost. Test transfer only with explicit source and target. One-time calibration does not yet test permanent learning. |
| [Hierarchical Self-Improvement v1, §3, 4.2.2](https://arxiv.org/html/2608.08466v1) separates worker, evolver and meta-evolver with memory limits | [Selection before use](../../src/evolution/predeploy.mts), [parent recovery tests](../../tests/evolution.test.mts) | **Extension.** Test a changed proposer against a fixed one on the same model. Freeze the outer tester, record cost per level and prevent raw memory exchange. Enlarging the initial check limit does not yet change the proposer. |

### Tools, coordination and cost

| Source and method | Existing local evidence | V7 treatment and application limits |
|---|---|---|
| [SoL-Pi v1, §2.4–3](https://arxiv.org/html/2609.20519v1) combines actions, context compaction, observation storage and verified summarization | [Component tests](../../tests/sol-components.mts) trigger component code on synthetic events | **Extension.** Compare features one by one and then combined against Pi. Measure trigger counts, restoration of original results and reducer cost. A tool that is merely offered or a short text session does not prove SoL-Pi savings. |
| [Dynamic Harness Search, SHIFT v1, §3 and Appendix A](https://arxiv.org/html/2610.04137v1) uses a policy, value estimates and Monte Carlo tree search to construct a graph per task | [Limited router](../../src/teams/router.mts), [search tests](../../tests/teams.test.mts) | **Extension.** Compare rule-based routing with learned search on the same options. Include prediction time and cost. Output-format fragment triggers do not test learned MCTS. |
| [Scaling Inference-Time Compute with Teams of Coding Agents v1, §2–5](https://arxiv.org/html/2610.17471v1) isolates worker use during planning, implementation and verification | [Delegation](../../src/teams/delegation.mts), [Council](../../src/teams/council.mts), [team tests](../../tests/teams.test.mts) | **C3 extension.** Separate the effect of each phase. Compare with solo under an equivalent collective cap. Record the token count of all workers and end-to-end time. One GPU can serialize logically parallel calls. |

## Software design reasons

- [Parnas, *On the Criteria To Be Used in Decomposing Systems into Modules*](https://www.cs.lafayette.edu/~gexia/cs301/resources/parnas.html) proposes hiding decisions that might change. Separate provider format, measurement and storage from policy selection. Test rules with direct observations without loading the model. Adding an abstraction layer for every function only lengthens control traversal.
- [Cabral et al., CAIN 2024, §3–4](https://arxiv.org/pdf/2402.05337) tests human understanding of ML code restructured with SOLID. Measure design success through contract clarity and tests that reject wrong data. That study did not measure inference speed. [Bacchelli and Bird, ICSE 2013, §III–IV](https://www.microsoft.com/en-us/research/publication/expectations-outcomes-and-challenges-of-modern-code-review/) observes the benefit of knowledge sharing in review. Include the reasons for rejecting a candidate so colleagues can check the decision.
- [Breck et al., IEEE Big Data 2017, §IV](https://storage.googleapis.com/gweb-research2023-media/pubtools/4156.pdf) builds a rubric for testing ML infrastructure. Separate data validity, execution success and prediction quality. The audit must detect logs whose content has changed even when the companion checksum is rewritten too. This test does not absolutely guarantee the origin of the log.
- [Evaluating AGENTS.md v1, §3–4](https://arxiv.org/html/2602.11988v1) reports extra cost and potential success decline when repository context burdens the agent. [Beyond the Model v1, §4–5](https://arxiv.org/html/2609.32459v1) finds that component benefits depend on the task and model. Therefore keep the core short and test additional instructions only when the trigger is active. Count all tasks when comparing policies, including those that do not trigger the fragment. Both preprints address tasks broader than one expression.
- [Rethinking the Evaluation of Harness Evolution v4, §3–4](https://arxiv.org/html/2607.12227v4) finds that simple search can compete when feedback access and cost are equalized. [Agentic Benchmark Checklist v1, §4](https://arxiv.org/html/2507.02825v1) discusses task validity and grading. Keep the Retry control, test initial cases that are actually wrong, and ensure empty or error output does not pass. Do not select a policy with private scores.

## How to read the decision

Suppose a larger quota finds a local answer before the model call. Token savings only count if the answer still passes the final tester and the additional checks and calibration do not erase the time benefit. Sum the cost of all attempts for each strategy, add its fixed cost once, then divide by the number of passing solutions. If there are no solutions or important costs are not recorded, that metric is unavailable. Use the number of unique tasks as the analysis unit. Do not inflate the sample by recounting calls on the same task.

Historical measurement definitions are in the [evidence map](../RISET.md) and [isolation audit](verified-reproduction.md). The design here does not guarantee a V7 win, frontier model compatibility, host sandbox safety or results on full repositories.
