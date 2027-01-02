# Engineering decisions for pilot 0.2.0

English · [Bahasa Indonesia](engineering.id.md)

Review date 29 December 2026. These decisions limit what can be concluded from the pilot. The prior research figures below are scientific context from the linked sources. TEOHE results may only be computed from the project's own experiment archives.

## 1. Separate mechanism changes from scoring changes

**Problem.** If a strategy also handles the network, reads the final tests and writes scores, swapping the model can change the meaning of success. Creating a class for every small operation also makes it hard for a reader to follow an experiment.

**Choice.** `src/contracts.mts` defines the operations that strategies actually use. `src/strategies.mts` registers functions of type `Strategy`. The controller injects functions to request answers and check development examples. The Pi adapter and response shape checks are in `pi.mts` and `src/bridge.mts`. Only the outer controller calls `grade` in `src/evaluator.mts`. To understand the dependency inversion, follow `ctx.ask` from the strategy to the controller. A strategy only needs to know that the result is text. It does not need to know the HTTP protocol or the Pi configuration files.

**Evidence and limits.** [Parnas, CACM 1972, Efficiency and Implementation section](https://www.cs.lafayette.edu/~gexia/cs301/resources/parnas.html) compares two designs for the KWIC problem. It recommends grouping by decisions that can change and also discusses the cost of cross-module calls. This is an example-based design argument. [Cabral et al., CAIN 2024, §§5–6](https://arxiv.org/pdf/2402.05337) tested 100 participants in three controlled experiments. Reorganizing ML code with SOLID helped comprehension. Participant recruitment and the code examples limit generalization. The effect on inference time still needs to be measured.

**Cost and rollback.** More interfaces add code-reading work. Add a port when there is a real need to replace an implementation or restrict privileges. To try a new strategy, register a function that accepts `Context` and test it with development cases. If adding a strategy requires a scoring change, cancel the registration and review the module boundaries again. Tests in `tests/evolution.test.mts` and `tests/teams.test.mts` use scripted inputs so that flow failures are easy to repeat.

## 2. Restrict the kind of code and its execution capabilities

**Problem.** Model output text can contain operations outside the task. Running code directly in Node or a child process can grant system access rights that are not needed. [The Node documentation](https://nodejs.org/api/vm.html#vm-executing-javascript) also warns that `node:vm` is not suitable for untrusted code.

**Choice.** `src/sandbox.mts` filters short arithmetic expressions and inserts them into a single function. The controller creates and cleans up temporary copies. Each case gets a new QuickJS context in WebAssembly with memory, stack and time limits. The context receives no host functions for the network or the file system. Policy code uses a small language in `src/evolution/policy.mts`. Its instructions only govern how a task is solved and checked. An agent cannot insert new operations to change scores or the budget through that language.

**Evidence and limits.** [Towards Practically-Secure Tools for AI Agents](https://atlas.cs.brown.edu/pdf/haven%3Aeuromlsys%3A2026.pdf) combines static checking with effect restrictions while a program runs. The pilot adopts the effect-restriction idea for a single function. It does not yet apply that research's static analysis. [The WebAssembly security model](https://webassembly.org/docs/security/) and [the QuickJS documentation](https://github.com/justjake/quickjs-emscripten) explain the role of host functions and resource limits. There are residual risks in the runtime and in trusted host code. QuickJS memory limits apply to the guest runtime. Interrupt time follows the interpreter's checkpoints. There is no guarantee of an RSS limit or an absolute time limit for the whole process.

**Cost and rollback.** New contexts add verification time, and the narrow grammar also rejects some valid solutions. The test `tests/sandbox.test.mts` checks the initial failure, a repair that passes twice, invalid output and examples that only pass the public tests. If a disallowed operation reaches the host or a private case leaks, stop evaluating generated code and return to selecting trusted patches. Running free-form projects or cross-file patches requires other, validated isolation.

## 3. Use fixed private tests and a retry control

**Problem.** A patch can fit a few examples yet fail at the input boundaries. A strategy with more calls can also win only because it gets extra chances.

**Evidence.** In the [QuixBugs study, Journal of Systems and Software, p. 10](https://arxiv.org/pdf/1805.03454), the researchers judged 180 of 338 patches that passed the test suite to be overfits. That study tested program repair tools different from TEOHE. [SWE-Bench Pro Verified, preprint §4.3](https://arxiv.org/pdf/2609.08149) shows how answers available through files or the network interfere with measurement. Some of the causal explanation there comes from LLM annotators and must not be treated as certainty. [AI Agents That Matter, §2](https://arxiv.org/pdf/2407.01502) found that simple strategies such as retry can compete with more complex agents on HumanEval. That result gives a reason to test simple comparators here.

**Choice.** Development tests produce feedback. Private cases in the evaluator produce only a final decision. The `sheets` example in `tests/sandbox.test.mts` clamps the maximum result so that it passes the public examples but fails for other inputs. Private tests are outside the model interface. Readers of the repository code can still see them. This pilot does not guarantee that a task has never been seen by a human or a model before.

**Cost and rollback.** `retry` tries a second answer with feedback. The team limit is computed in `src/budget.mts` and covers extra calls. The actual number of calls can differ between strategies. Therefore, show time and usage of all roles together with the pass rate. If a check finds a leak, mark the batch as affected and keep its archive. Protocol fixes go into a new version. Do not change the old grader to favor a candidate.

## 4. Reconstruct results from raw files

**Problem.** Copying a finished table can produce the same numbers even if the analysis is broken. Re-running inference can also differ in time and answers.

**Choice.** Lock tools in `pixi.lock` and `package-lock.json`. Store the effective configuration, order, source identity and runtime in a manifest before execution. `src/study.mts` checks archive integrity and reconstructs experiments according to the schedule. `src/trace.mts` restores model observations and recorded times, checks the order and rejects leftover events. Development checks and grading are run again. During reproduction, model processes outside that boundary are not run again. Replay time is not new model latency.

**Evidence and limits.** [Baek and Pradel, ASE 2026, §1 and Table 1](https://software-lab.org/publications/ase2026_Artisan.pdf) explains the need for auditable execution evidence and the risk of copying results. [The Khan Lab rubric](https://khanlab.bio/cbio7501-f26/assessment/capstone-rubric.html) adds checks in a clean copy, dynamic reports and independent repeats. The rubric is an educational guideline. The weights displayed by the course are still provisional. Running local CI or checking checksums yourself does not yet provide independent confirmation of the logs' origin.

**Cost and rollback.** Replay requires trace storage and CPU cost, but needs no additional model calls. If a file is missing, a schema is unknown, a hash does not match or a result differs, stop building the table. Restore the matching code version and original archive. Replacing checksums to pass verification removes the value of the integrity check. Procedures and platform limitations are in the [toolchain guide](../toolchain.md).

## 5. Use the task as the unit of comparison

**Problem.** Three repeats of the same task still contain one kind of difficulty. Treating all answers as samples of independent tasks can make results look more certain.

**Choice.** Compare strategies on matched tasks and repeats. Average the repeats within each task, then take paired differences between strategies. For a follow-up study with enough independent tasks, resample task identities together with all pairs and their repeats for bootstrap intervals. Separate between-task variation from between-repeat variation. [ExpertCrowd-SWE, preprint, p. 9](https://arxiv.org/pdf/2611.13246) distinguishes those two sources of variation. [Quantifying Ranking Uncertainty, preprint](https://arxiv.org/pdf/2607.16259) shows that the choice of task group can change rankings on MMLU. Its generalization to software repair still needs testing.

**Cost and rollback.** Adding task families requires more computation than merely adding bootstrap simulation after collection. The values for the three pilot tasks are reported descriptively. Do not infer population superiority or noninferiority from development data. If a pair is missing, show the failure and defer comparative claims. Cost per success uses all costs, including failures. If there is no success, the ratio is undefined.

## Test and review matrix

[Breck et al., IEEE Big Data 2017, §§II–VII](https://storage.googleapis.com/gweb-research2023-media/pubtools/4156.pdf) assembled 28 checks across four areas and interviewed 36 Google teams. The matrix below adapts the relevant areas. No production readiness score is given to the pilot.

| Area | What can be checked | What still needs proof |
| --- | --- | --- |
| Data | Manifest, schema, checksum, schedule, task separation boundaries | Diversity and origin of tasks from external repositories |
| Model | Model and revision in `src/bridge.mts`, token limits and agreement between answers and the recording | Stability across devices and models |
| Infrastructure | CI, strategy contract tests, sandbox, replay and rollback | Results from separate runners and repeats by other parties |
| Monitoring | Local limits, provider failures, available duration and usage | Production service drift does not apply to a static archive. Energy consumption needs special instrumentation |

In a review, show the problem being changed, the alternatives rejected, a failure example, the test that distinguishes them and how to restore the old version. [Bacchelli and Bird, ICSE 2013, §§VII–VIII](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ICSE202013-codereview.pdf) highlight the importance of context and knowledge transfer during review. This qualitative study at one company does not prove that three rounds of automated reviewers guarantee freedom from defects.
