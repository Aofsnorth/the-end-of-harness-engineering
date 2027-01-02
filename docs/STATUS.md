# Initial collection status · TEOHE 0.2.0

English · [Bahasa Indonesia](STATUS.id.md)

Update 30 December 2026 WIB. The initial study was measured from HEAD `67d68e1` plus working files. Both V6 manifests record `5510706` plus working files. The Git identity in the logs still reflects the state at measurement time. The initial deadline was 30 December; the time was not yet fixed. This status distinguishes whether the software passes from whether AI answers pass.

## V7 · Pilot per profile

The [V7 guide](V7.md) separates the CPU experiment that runs through `pixi run reproduce` from the GPU pilot. The measurement plan and code are locked at `aaf8f05`. The initial Qwen test before this commit completed 18 trials without errors after a Windows cache directory fix. Every strategy solved one of two tasks. Validation kept 16 initial checks. Measurements before the commit are development evidence. The report from the corresponding clean checkout is the collection reference. Claims about archives and releases in the historical sections below remain tied to their revisions.

## How to read this history

Milestone notes 0–12 keep the command names and results as they were at measurement time. In the current version, use `pixi run reproduce-offline` for archive analysis that was formerly called `reproduce`. The `pixi run reproduce` task now also runs the CPU demo. See the [current commands](toolchain.md) and the [three-minute guide](SIDANG.md).

## Milestone 0 · Audit before implementation

Four specifications in the local package were read before copying code. The original package is excluded from Git. `git status --short --branch` showed main following origin/main, README and LICENSE already changed by the user and the initial package not yet tracked. The README title and license attribution were kept. There were no new commits or changes to global Pi.

| Check around 18:55 WIB | Result and decision |
|---|---|
| `Get-CimInstance Win32_OperatingSystem`, `Get-CimInstance Win32_Processor`, `Get-PSDrive` | Windows 11 Pro build 28000, Ryzen 7 7435HS, 16 GiB RAM, about 2 GiB RAM available, about 57 GiB free on D and about 46 GiB on C. Write operations succeeded in the checkout and temporary directory. |
| `nvidia-smi` | RTX 4060 Laptop 8,188 MiB, 2,047 MiB used during the audit, driver 621.40 and CUDA UMD 13.5. Actual availability changed during the work. |
| `Get-Command`, `Get-NetTCPConnection -State Listen` | WSL, Docker, nvcc, sglang and vllm were not found in PATH. There was no listener on the common ports checked: 8000, 30000, 1234, 8080, 11434 and 8888. Windows features were not changed. |
| `node -v`, `npm -v`, `python -V`, `pixi --version`, `git --version` | System Node 26.7.0, npm 12.2.1, Python 3.12.10, Pixi 0.87.0, Git 2.55.0.windows.5. The initial Python had torch 2.5.1+cu121 with CUDA active and Transformers 4.48.3. |
| Model inventory, `node cli.mts doctor` | Two local LFM3 GGUF files, BF16 and Q8_0, were not used. Pi 1.12.0 and SoL-Pi 9f549646 were detected. Lock files in the global checkout differ, so live uses a separate source clone. |
| From the initial package, `node --test tests.mts`, `node cli.mts demo`, `node cli.mts smoke`, `node --test integration.mts` | 8 unit tests passed, one integration test passed. 9 simulations produced 11 requests. Pi offered an empty list and Sol offered obs_recall. All of it was synthetic. |
| `pixi install --locked`, `pixi run --locked reproduce` from the initial package | Passed but used Node from PATH and simulations, without reports. The next fix locked the toolchain and included data checks. |

## Milestone 1 · Code expressions and private grading

- **Change.** The stock task, label sheet and cyclic index start from a wrong JS expression. The controller makes a file copy per test and executes expressions that pass the grammar in QuickJS Wasm. A separate QuixBugs port uses MIT-licensed inputs.
- **Reason.** Parnas supports separating decisions. The risk of patch overfitting on QuixBugs requires new private tests. Only the controller holds the evaluator.
- **Evidence.** `pixi run node --test tests/sandbox.test.mts tests/quix.test.mts`. Initial code checks fail, the trusted patch passes twice and an answer that only matches the examples fails the private tests.
- **Limits.** There are no multi-file edits, installation of dependencies proposed by an agent, or sandbox for complete Python repositories yet.

## Milestone 2 · Inference and measurement

- **Change.** A local native Transformers 5.27.1 and PyTorch 2.10.0+cu128 server uses a separate Python 3.12.15. The weight, tokenizer and template SHA-256 match. The XML probe for lookup succeeded without running the tool. The machine does not use llama.cpp.
- **Reason.** SoL-Pi and HarnessTax require evidence of effective requests. BATS motivates resource reservation outside the agent. Trial time includes Pi and the evaluator.
- **Evidence.** `pixi run node cli.mts audit data/raw/pilot-lfm3.jsonl` replays 36 trials and 63 calls. Pi and retry each pass 3/9. Sol and TEOHE pass 0/9. All nine TEOHE changes fail the grammar. The separate stock repetition in `clean-pair` confirms two repetitions from a fresh state.
- **Limits.** While loading the weights, two initial diagnostic requests exceeded the 120 and 60 second timeouts. The first HTTP probe rejected the array message shape before normalization was fixed. All of that happened before the pilot schedule. Between 19:19:45 and 19:20:43 WIB, test dependencies were briefly installed in the temporary SoL-Pi clone used by the pilot. Those dependencies were moved to the test clone, cleanliness was verified and the trial was not discarded. The clean repetition has a separate name. Do not draw conclusions about time ranking.
- **Cost example.** Total pilot trial duration is about 374.3 seconds without server loading time. This is an observation on this machine. Desktop activity and other load varied.

## Milestone 3 · Policy changes and delegation

- **Change.** The registry covers evolution, revision, delegation, team selection and limited JS function changes. Proposers, evaluation and accept or cancel decisions are recorded. The learning mode separates transfer across tasks from adaptation within one task.
- **Reason.** SylphAI and Hierarchical Self-Improvement provide nested loops. Meta-Harness motivates evidence archives. Exo limits change authority. SHIFT, Teams and HCL guide the delegation and learning experiments. Details per paper are in the [research map](RISET.md).
- **Evidence.** The five controls were tried on stock in `controls`. Council exhausted its quota of 24 calls without passing. Tabular training is recorded in `rl-lfm3`, the router in `router-lfm3` and two-level selection in `b3-lfm3`. The B3 path keeps the parent revision. Tests with a model confirm the workflow, while effectiveness needs evidence on new tasks.
- **Limits.** There is no GRPO training claim, full SHIFT replication or second-model evaluation. Full SoL-Pi was tested through synthetic events. No active free tools exist in the model path.

## Milestone 4 · Reproduction and audit

- **Change.** Raw data, derived data, logs and reports are separated. `data/index.json` locks the catalog and hashes. CI defines Windows and Linux jobs. Quarto renders reports and presentations.
- **Reason.** The Khan Lab rubric emphasizes recomputation and traceable sources. See the [engineering ADR](adr/engineering.md) and [toolchain](toolchain.md).
- **Evidence.** Run `pixi install --locked` then `pixi run reproduce`. Negative tests fail a missing archive, a wrong checksum, a foreign schema, a wrong order and a score change even when the checksum is recomputed.
- **Limits.** At this stage the changes were not yet committed, so the public clone did not contain these results at that time. Local verification used a fresh HEAD clone plus source files visible to Git. There is no claim that GitHub Actions or third-party reproduction has run.

## Initial verification record, 29 December 2026

The catalog covers 12 development archives and 244 recorded model calls. This count excludes initial probes or fixtures. Model identity and data hashes are in every header and in the catalog. Analysis commands check every file, rerun strategies from stored responses and check scores. There were no requests to paid providers. The server was stopped after collection, so the GPU no longer holds the weights.

| Archive | Command or check | Meaning |
|---|---|---|
| `pilot-lfm3`, `clean-pair`, `controls` | `pixi run node cli.mts audit data/raw/controls.jsonl` | Main comparison, clean repetition and five controls. Differences in sample size must not be ignored. |
| `ablation-plain`, `bounded` | `pixi run node cli.mts audit data/raw/bounded.jsonl` | Without extensions. On sheets the model chooses digit 1. The controller builds the patch `failed ? 1 : 0`, checks both branches, executes the policy, then cancels because the development score does not rise. The model chooses an alternative defined by the researcher. It does not write free JS programs. |
| `quix-lfm3` | `pixi run node cli.mts quix replay data/raw/quix-lfm3.jsonl` | All four answers on the JS port fail. There is no official Python benchmark score. |
| `router-lfm3`, `rl-lfm3`, `b3-lfm3` | `pixi run node cli.mts learn replay data/raw/b3-lfm3.jsonl` | Training and frozen evaluation are separate. Table parameter updates do not guarantee success on stock. |
| `stream-lfm3`, `reverse-lfm3` | `pixi run node cli.mts learn replay data/raw/reverse-lfm3.jsonl` | Two phase orders from empty memory. No candidate passes. A zero forgetting value occurs together with a zero probe score. |
| `mechanisms` | `pixi run node cli.mts audit data/raw/mechanisms.jsonl` | One test per variation on stock. Includes planning, verification, archive lookup, Pareto selection and quota awareness. Not enough yet to estimate effects. |

On Windows, `pixi run reproduce` returns exit 0, checks TypeScript, formatting and lint, and runs 58 tests without failure. The optional Pi integration with local SDK 1.12.0 and separate probes of four SoL-Pi mechanisms also pass with synthetic inputs. Eight slides and the report were rendered, then the report opening view and the pilot table on the fifth slide were inspected in Chrome. Numbers can be reproduced without a server.

The command for the two snapshots is `pwsh -File scripts/verify-clean.ps1 -Offline`. Each clone comes from local HEAD with 124 source and data files at test time, without an old environment. The package cache is reused. Compare `data/derived/SHA256SUMS`, especially the `summary.json` hash expected to be `1e16f015f5b396add850ce89a44aa840955eb39d4f89e0ae01faa0ddc298d753`. Session documentation changes after verification do not affect the computation. Some scripts and strategies were also added after the first pilot, so not all source hashes from the first pilot are identical to the final tree. The evaluator hash and decision replay are still checked.

## Milestone 5 · Matched comparison and GPU capacity on 30 December

**Question.** How do we know a score difference comes from the chosen instruction, if one strategy gets more calls to think? Based on [Wang et al.](https://arxiv.org/html/2607.12227v4), the new control spends the same selector calls but withholds the instruction. See the [paired protocol](adr/matched.md). The document SHA-256 before and after measurement is `986cc1d7f04e74ae0491d1afb572f06e91108068732cc86f20c5135f7b12439c`. This is local evidence, without a third-party timestamp.

**Model evidence.** `matched-lfm3` adds 18 trials, 48 calls and 171.338 seconds of trial time. The catalog now covers 13 task archives with 292 calls, plus one separate GPU capacity archive. The call count covers all roles. The number of independent tasks is much smaller. Check the result with `pixi run node cli.mts audit data/raw/matched-lfm3.jsonl`.

| Pi without extensions | Passed private tests | Calls | Input and output tokens | Seconds |
|---|---:|---:|---:|---:|
| Direct retry | 4/6 | 12 | 2766 | 41.916 |
| Shadow, instruction withheld | 4/6 | 18 | 3726 | 59.487 |
| Template, instruction applied when valid and needed | 2/6 | 18 | 3926 | 69.935 |

All six pairs match for the initial answer and selection. On the two repetitions of task `sheets`, the model chooses 1 and the additional instruction is actually sent. The worker inserts an explanation after the formula, so the contract fails. Both controls send only the formula and pass. The other four pairs do not test the instruction effect because the selector sends an invalid proposal. The descriptive difference over all pairs of −33.3 percentage points comes from one task. This result cannot be generalized. The evaluator and resource limits keep the hash `4b3b196cbc5f063d64512c1835cf00483a113edfb4e3baf61cd57b7f09a3396d`.

**GPU evidence.** `pixi run node cli.mts batch data/raw/batch-lfm3.jsonl` reads three measurement blocks after warm-up. 21 of 21 measurement responses follow the XML pattern. Aggregate capacity for batch 1, 2 and 4 is 13.62, 29.13 and 54.36 tokens/second respectively. [Calculation method and limits](adr/batch.md) explain why task completion time does not necessarily improve as well.

**Verification.** Initial checks found an adapter hash difference during learning replay. The code tied to the trial was restored and probe validation moved to the manifest boundary. Strict source checks remain active. The next test run passed 63 tests, TypeScript, formatting, lint and analysis of 14 archives. The `summary.json` hash is now `0fc4d3a755f0a7d4b3e3b8cff9030f279fcb4c190a5abccaf61e549f3090d5ee`. The old numbers above apply only to the 12-archive version. The temporary server has been closed. There is no claim about other models or machines.

## Milestone 6 · Gradual repair on development tasks

**Problem.** Early TEOHE added a tool schema and requested a policy proposal on every task, including when the first worker answer already passed. The pilot did not separate the benefit of a second chance from the benefit of a policy change. A revision chance is cheaper than always requesting a diagnosis.

**Change.** The [adaptive strategy](../src/adaptive.mts) uses Pi without extensions and keeps an answer that already passes the public examples. It requests one revision when needed. If two answers fail, TEOHE v2 asks the model to choose the next instruction. TEOHE v3 adds failure-classification examples and a fallback rule. The selector proposes a digit, the controller builds a limited policy expression and checks both branches in QuickJS. Success of the fallback rule is reported separately. Expression grading still uses the full text given by the worker.

**Basis.** [Wang et al.](https://arxiv.org/html/2607.12227v4) note that revision with feedback can explain a score increase. The `retry4Plain` control therefore allocates up to four calls to the worker. TEOHE v3 can spend one call to select a policy. Separating proposal and testing follows the idea of [Exo](https://arxiv.org/html/2611.00463v1). The three choices and the fallback rule are still defined by the researcher.

**Evidence.** Both rounds below use the same three development tasks. Each configuration was called again through Pi. Time and tokens include failures.

| Archive | Method | Passed | Calls | Tokens | Seconds |
|---|---|---:|---:|---:|---:|
| adaptive-dev | Pi | 1/3 | 3 | 611 | 9.548 |
| adaptive-dev | Retry | 2/3 | 7 | 1931 | 35.340 |
| adaptive-dev | TEOHE v2 | 2/3 | 7 | 1781 | 34.142 |
| guided-dev | Pi | 1/3 | 3 | 611 | 9.732 |
| guided-dev | Retry | 2/3 | 7 | 1931 | 33.012 |
| guided-dev | TEOHE v3 | 2/3 | 7 | 1728 | 29.230 |

The initial answer passes on stock. On the label sheet, feedback is enough to change rounding to round up. The cyclic index still fails. On the last task the v2 selector writes a long paragraph. The v3 selector produces a valid digit 3, but the worker still adds an explanation. **On this data the first revision explains the entire gain in success.** The check can be repeated with `pixi run node cli.mts audit data/raw/guided-dev.jsonl` and `pixi run node --test tests/adaptive.test.mts`.

**Limits.** Versions v2 and v3 are experimental strategies in TEOHE 0.2.0. Directly comparing early TEOHE scores from the pilot with the new versions combines several changes at once. No model weights were retrained.

## Milestone 7 · Confirmation against Pi on 12 new families

**Protocol.** On 30 December 2026 at 00:35:58 WIB, the [plan](../data/confirmation-plan.json) was frozen with SHA-256 `c7db9623feece3ef35921cfd348cae7dc67fcdcc4340027e74ab2583037294a6`. [Technical decisions](adr/confirmation.en.md) and [tasks](adr/confirmation-tasks.md) separate development from confirmation. Twelve tasks were constructed before the trials. The new evaluator applies only to those tasks. The pilot evaluator keeps its old hash. One local LFM3-1.7B BF16 model runs through Pi without tools. Each task has three public cases and eight private cases.

**Evidence.** All 36 trials finished at 00:45 WIB without timeout or service errors. Total trial time is 537.237 seconds, excluding model loading. The [log](../data/raw/confirm-lfm3.jsonl) SHA-256 is `07918cc084bb56c04ae052347842a1089fa88ff53f9b8cec8ce2c263e8a1216c`. All 21 files tied to the protocol match when checked again. The `compare` display command and report material were added separately from the measurement path. A second check in Python against the raw data confirms the number of passes, calls, tokens, time, prompt equality and win, tie and loss pairs.

| Path | Passed | Calls | Tokens | Seconds | Seconds/solution | Tokens/solution |
|---|---:|---:|---:|---:|---:|---:|
| Pi | 1/12 | 12 | 2874 | 66.576 | 66.576 | 2874 |
| Retry | 4/12 | 43 | 13820 | 260.445 | 65.111 | 3455 |
| TEOHE v3 | 2/12 | 43 | 11882 | 210.216 | 105.108 | 5941 |

**Meaning.** All first prompts and responses are identical per task. The eleven first-revision prompts are also identical between the two methods that revise. TEOHE v3 wins once against Pi, ties eleven times and never loses. The difference is +8.33 percentage points. The descriptive 95% bootstrap interval ranges from 0 to +25 points, two-sided exact p 1.0. Against retry, TEOHE v3 wins zero, ties ten times and loses twice. The difference is −16.67 percentage points, interval −41.67 to 0 points, exact p 0.5. The sample is small and deliberately chosen. These numbers do not yet provide a basis for general conclusions or statistical equivalence.

**What to explain during the defense.** All three pass on `duration`. TEOHE and retry add one success on `mirror` after the first revision. Retry also passes `triangle` and `series` on the fourth trial. On ten selector calls, every proposal is digit 3. All are valid; none adds a success. The strategy does not yet show varied and effective selection. TEOHE v3 exceeds Pi in the number of passes on this sample. Time and token cost per success is higher. If choosing a strategy based on this sample, conditional retry gives the highest result.

**Reproduction.** Run `pixi install --locked`, `pixi run reproduce-offline`, then `pixi run node cli.mts compare data/raw/confirm-lfm3.jsonl`. The full catalog after expansion covers 16 task archives with 424 calls, plus one separate batch measurement archive. New inference details are in [LIVE](LIVE.md). To verify the local source package, after creating both ZIPs use `pwsh -File scripts/verify-package.ps1 -Offline` with a filled cache.

## Milestone 8 · Comparison of v4 with Retry on two models

**What changed.** On 30 December 2026 WIB, the v4 strategy keeps up to four worker calls, adds a format check and then tries local edits if the worker response still fails. The goal is to address format failures and the cost of the v3 selector chance. This experiment tests a strategy written by the researcher without weight updates. See [method and research basis](adr/transfer.en.md), the [adapter contract](adr/portable.md) and [task construction](adr/transfer-tasks.md).

**What is locked.** The [plan](../data/transfer-plan.json) with SHA-256 `51625b7a9d00d33f3a461db0d206f6882b66737a756cc9317dec947d37b3b3f7` contains two profiles, 12 new families, order, method codes and the evaluator. Both profiles run Pi 1.12.0 without tools, Transformers 5.27.1, PyTorch 2.10.0+cu128 BF16 on an RTX 4060 Laptop. The per-task maximum is 4 calls, 16,384 tokens, 180 seconds and 64 public candidate checks. GPU measurements run sequentially. There is no reselection of results. [LFM3](../data/raw/transfer-lfm3.jsonl) finished at 01:12 WIB with hash `91ab5b7dab07614b4703acff294192141ebec5fd5db0c47bce375152d8262315`. [Qwen](../data/raw/transfer-qwen-coder.jsonl) finished at 01:16 WIB with hash `011490c9c5580660880413d8db1ba9f3ca7c8f58759f6b243edae2bbfb9df481`.

| Profile | Method | Passed | Calls | Tokens | Public checks | Seconds |
|---|---|---:|---:|---:|---:|---:|
| LFM3-1.7B | Retry | 8/12 | 30 | 9121 | 30 | 162.520 |
| LFM3-1.7B | Retry + format | 9/12 | 27 | 8181 | 38 | 155.894 |
| LFM3-1.7B | V4 | 9/12 | 27 | 8181 | 172 | 149.379 |
| LFM3-1.7B | No-model search | 2/12 | 0 | 0 | 249 | 0.412 |
| Qwen2.5-Coder-0.5B-Instruct | Retry | 0/12 | 48 | 10328 | 48 | 82.559 |
| Qwen2.5-Coder-0.5B-Instruct | Retry + format | 0/12 | 48 | 10328 | 48 | 74.851 |
| Qwen2.5-Coder-0.5B-Instruct | V4 | 2/12 | 48 | 10328 | 416 | 79.958 |
| Qwen2.5-Coder-0.5B-Instruct | No-model search | 2/12 | 0 | 0 | 249 | 0.426 |

**How to read.** All 96 trials finished without service errors or timeout. 72 trials use a model and 24 are controls without a model. The 228 new calls bring the total to 652 calls in 18 task archives, excluding one batch archive, probes and synthetic tests. Recorded trial duration is 705.999 seconds or about 11 minutes 46 seconds, excluding service loading. This is a time reference for replication, not a guarantee. The prompt after the template and the first text of the three model paths match for 12/12 tasks within each profile. On this set no final answer passes the public checks and then fails the private cases. A separate regression test still checks that possibility.

**Paired results.** On LFM3, v4 wins 1, ties 11 and loses 0 against Retry. The difference is +8.33 percentage points, 95% bootstrap interval 0 to +25, two-sided exact p 1. Six v4 successes come from complete responses, three from formatting. Only `overlap` adds to the number of passes compared with Retry. On Qwen, v4 wins 2, ties 10 and loses 0. The difference is +16.67 points, interval 0 to +41.67, exact p 0.5. Both successes come from local edits in `matrix` and `routes`. No-model search passes the same two tasks in both schedules. The Qwen results do not show added value from the model draft beyond that rule. On LFM3, Retry + format scores the same as v4 with 134 fewer checks. A time difference from a single measurement does not establish the fastest strategy.

**How to prove it.** Run `pixi install --locked` and `pixi run --locked reproduce-offline`. Replay checks the strategy and evaluator from the log. Python recomputes cost and pairs from JSONL and compares them with the CSV and JSON output of TypeScript. For one task check, run `pixi run node cli.mts explain-transfer data/raw/transfer-lfm3.jsonl overlap` and `pixi run node cli.mts explain-transfer data/raw/transfer-qwen-coder.jsonl matrix`. See [LIVE](LIVE.md) for new inference. This sample does not measure single-call Pi separately. The comparison with Pi in milestone 7 uses other tasks.

**Working release verification.** On Windows, `pixi run --locked reproduce` passes 87 TypeScript tests and 5 Python tests, type checks, formatting, lint, catalog replay and the Python audit. Quarto produces reports and presentations. Both explanation commands above were also run on the original archives. Automated tests check the software flow. Model scores come only from real inference logs. ZIP and source copy verification use scripts under `scripts/`. There is no evidence yet that remote CI has run.

**Limits.** This is a system test on 12 short tasks with one measurement per combination. Both intervals against Retry include zero. There is no significance claim, generalization to all models, win over all comparators, or effective policy evolution. Strategy selection started from LFM3 development logs. The protocol has now been seen and requires new tasks if the strategy changes. The additional Qwen model does not yet meet the Nanbeige INT4 target.

## Milestone 9 · Nanbeige4.3-3B and direct single-call Pi

**Change and reason.** The third model was tested on the known transfer set. Single-call Pi gets its own measurement block. Official Nanbeige4.3-3B weights are about 8.34 GB, so NF4 quantization is used when loading the model with BF16 compute. Two architecture modules and two weight shards were verified together with the tokenizer files. The [protocol](adr/nanbeige.en.md) records the source, limitations and the first trial that was stopped due to sampling. The [initial plan](../data/nanbeige-initial-plan.json) is kept. The [revised plan](../data/nanbeige-plan.json) SHA-256 is `aca5f410c7b208fb62ad7b0550afcf45e2b7b665b51d06adc6d5ca0b49e183d1`.

**Evidence.** The full repetition uses `greedy_search` with 154 NF4 linear layers, two passes and 22 Transformer layers. All 60 trials finished without errors. The greedy version started at 01:55 WIB and finished at 02:09 WIB on 30 December 2026, including initial loading. The [index](../data/supplement/index.json) binds two logs with checksums. The records contain 80 model calls. The prompt and first text match on all twelve tasks for the four model-based methods.

| Path | Passed | Calls | Candidate checks | Tokens | Seconds | Tokens/solution | Seconds/solution |
|---|---:|---:|---:|---:|---:|---:|---:|
| Pi | 6/12 | 12 | 0 | 2631 | 48.303 | 438.5 | 8.05 |
| Retry | 6/12 | 30 | 30 | 7693 | 132.921 | 1282.2 | 22.15 |
| Retry + format | 10/12 | 19 | 30 | 4823 | 89.268 | 482.3 | 8.93 |
| TEOHE v4 | 10/12 | 19 | 142 | 4823 | 91.235 | 482.3 | 9.12 |
| No-model search | 2/12 | 0 | 249 | 0 | 0.469 | 0 | 0.23 |

**Interpretation.** Compared with both Pi and Retry, v4 wins 4, ties 8 and loses 0. The difference is +33.33 percentage points, exploratory 95% bootstrap interval +8.33 to +58.33, two-sided exact p 0.125. The exact test uses only the four pairs that differ. Do not treat the bootstrap interval on such a small sample as certainty. All four additions come from formatting on `bearing`, `clip`, `days` and `overlap`. The other six pass as complete responses. Local edits add no passes and consume 112 additional candidate checks compared with Retry + format. V4 uses time and tokens per success that are lower than Retry while also higher than Pi. Quality and efficiency do not yet win together against every control.

**How to check and limits.** Follow [step 7](LIVE.md) or run `pixi run node cli.mts explain-transfer data/supplement/nanbeige.jsonl bearing`. This comparison applies to one NF4 configuration without tools, on short tasks that the researcher had already studied. There is no measurement of the official INT4 checkpoint or frontier billing.

## Milestone 10 · Cost and time on eight configurations

**What is tested.** On 30 December 2026 WIB, a fresh Nanbeige4.3-3B NF4 server processes every task and configuration pair in random order. The [plan](../data/harness-plan.json) was frozen before measurement with hash `064d4c4366c71a8d1391426c917f04c266cc88b78789b2ec4d80720744f58787`. Versions: Pi 1.12.0, Claude Code 2.1.358, OpenCode 2.7.0, MiniMax Code 0.8.5 and DeepSeek Harness 0.4.0-rc.2. See [why tools are limited and configurations are chosen](adr/harness.en.md). Here Claude Code means a CLI application that uses local Nanbeige. Provider models are not called. The same applies to MiniMax and DeepSeek.

**Results.** Measurements at 08:22–08:33 WIB record 96 trials, 128 calls and 664.031 seconds of trial duration. The [log](../data/supplement/cli-nanbeige.jsonl) has hash `41c1ed7c28690e5305615b275a10ac6e994ed3e0cf13974e642c2b2e76d1ad83`. The whole schedule finished. The process returns code 2 because five trials hit CLI errors. All five related responses reach the 96-token limit and their cost is recorded in `unreturned`. Two on Claude Code, two on OpenCode and one on DeepSeek Harness. There is no deletion or selective repetition.

| Path | Passed | Calls | Tokens | Seconds | Seconds/solution | Tokens/solution |
|---|---:|---:|---:|---:|---:|---:|
| Pi | 6/12 | 12 | 2631 | 45.011 | 7.50 | 438.5 |
| Retry | 6/12 | 30 | 7693 | 135.556 | 22.59 | 1282.2 |
| Retry + format | 10/12 | 19 | 4823 | 89.956 | 9.00 | 482.3 |
| TEOHE v4 | 10/12 | 19 | 4823 | 89.846 | 8.98 | 482.3 |
| Claude Code | 7/12 | 12 | 2665 | 54.030 | 7.72 | 380.7 |
| OpenCode | 4/12 | 12 | 6970 | 94.529 | 23.63 | 1742.5 |
| MiniMax Code | 5/12 | 12 | 12021 | 86.063 | 17.21 | 2404.2 |
| DeepSeek Harness | 5/12 | 12 | 3973 | 69.040 | 13.81 | 794.6 |

**Interpretation.** Against Retry, v4 solves four additional tasks with fewer tokens and less time per success. Against Pi, v4 adds four passes with higher usage per success. Claude Code has the lowest token usage per success and Pi the lowest time. V4 matches Retry + format on every task. V4 fails on `admit` and `promo`. OpenCode succeeds on `promo`. No paired comparison of v4 on this schedule has a two-sided exact p below 0.05. This is a small descriptive study. The time ranking between v4 and Retry + format reverses compared with the earlier study. The total difference of 0.110 seconds is very small.

**Additional analysis.** [Uniform formatting](adr/harness-format.md) of recorded first answers raises the number of passes for Pi from 6 to 9, Claude Code 7 to 9, OpenCode 4 to 6, MiniMax Code 5 to 7 and DeepSeek Harness 5 to 8. The original scores do not change. This additional interpretation contains no new inference time. Three of the four differences against Pi can already be recovered from the first answer. The benefit of revision needs to be isolated on more tasks.

**Limits and reproduction.** Differences in the number of chances, the habit of continuing text past the length limit and the default prompt size are experimental factors. These results do not measure full mode with tools. API prices, electricity consumption, training cost and break-even points for production use are not yet available. See the [replication guide](LIVE.md) and [defense narrative](SIDANG.md). On Windows, `pixi run --locked reproduce` passes 100 TypeScript tests and 8 Python tests, type compilation, lint, formatting, data audit and rendering. A Python recheck matches the tables of 60 initial Nanbeige trials and 96 CLI trials. The GPU service has been closed.

## Milestone 11 · Measuring the cost of checks before inference

**Change.** On 30 December 2026, the [v5 plan](../data/fresh-plan.json) was frozen with SHA-256 `57b264ff0d5b023b16dcf77954e872ad95e2ec92e290a650844ff60a5fab33c1`. Six strategies × 12 new families × two models. The [policy](../src/fresh/strategy.mts) filters one-step mutations before requesting an answer. If the full scan finds only one candidate, v5 skips the model. If not, v5 calls Retry + format. V4 searches for a repair from the draft after the model fails. All methods use a [new evaluator](../src/fresh/grade.mts) locked before the experiment. The evaluator of the earlier study remains.

**Reason.** In the earlier CLI test, v4 and Retry + format reach the same score with identical token usage. Changing only the order could offer a chance to save calls, but v5 also changes the candidate source and the acceptance criteria. The main comparator follows the [protocol](adr/fresh.en.md). Simple mutations are inspired by PraPR, example separation follows research on repair overfitting, the limits use BATS principles, resource measurement follows HarnessTax and per-model reporting refers to Pairing Matters.

**Execution.** Collection ran at 08:47:55–09:28:05 WIB including loading and replay, on one RTX 4060 Laptop GPU. [LFM3](../data/fresh/lfm3.jsonl) uses 173 calls with 1,041.145 seconds of trial time. [Nanbeige](../data/fresh/nanbeige.jsonl) uses 154 calls with 795.434 seconds. All 144 trials are complete, without errors or timeout. In both profiles, the prompt and first response in the paths that use a model are identical on 12/12 tasks each. The [index](../data/fresh/index.json) binds both logs.

| Model | Strategy | Passed | Calls | Checks | Tokens | Seconds | Seconds/solution | Tokens/solution |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| LFM3 | Pi | 0/12 | 12 | 0 | 3,120 | 74.033 | NA | NA |
| LFM3 | Retry | 1/12 | 47 | 47 | 15,069 | 274.622 | 274.62 | 15,069.0 |
| LFM3 | Retry + format | 4/12 | 40 | 68 | 12,794 | 239.579 | 59.89 | 3,198.5 |
| LFM3 | v4 | 6/12 | 40 | 338 | 12,794 | 248.411 | 41.40 | 2,132.3 |
| LFM3 | v5 | 4/12 | 34 | 389 | 10,755 | 203.964 | 50.99 | 2,688.8 |
| LFM3 | No-model search | 1/12 | 0 | 315 | 0 | 0.536 | 0.54 | 0 |
| Nanbeige | Pi | 1/12 | 12 | 0 | 2,751 | 49.683 | 49.68 | 2,751.0 |
| Nanbeige | Retry | 1/12 | 45 | 45 | 12,107 | 211.384 | 211.38 | 12,107.0 |
| Nanbeige | Retry + format | 5/12 | 34 | 50 | 9,369 | 181.410 | 36.28 | 1,873.8 |
| Nanbeige | v4 | 5/12 | 34 | 329 | 9,369 | 192.819 | 38.56 | 1,873.8 |
| Nanbeige | v5 | 5/12 | 29 | 370 | 8,102 | 159.616 | 31.92 | 1,620.4 |
| Nanbeige | No-model search | 1/12 | 0 | 315 | 0 | 0.522 | 0.52 | 0 |

**Reading.** V5 and Retry + format have identical results on all tasks. Compared with this control, v5 saves 14.9% time and 15.9% tokens per success on LFM3 and 12.0% and 13.5% on Nanbeige. Compared with Pi and Retry on Nanbeige, v5 wins 4, ties 8, loses 0, two-sided exact p 0.125 for each comparator. On LFM3, v5 vs Pi has 4 wins, 8 ties, 0 losses (p 0.125) and vs Retry 3 wins, 9 ties, 0 losses (p 0.25). The per-success ratio for Pi on LFM3 is undefined. Compared with v4, v5 loses two tasks on LFM3 and uses 23.2% more time and 26.1% more tokens per success. The conclusion depends on the model and strategy pair.

**How to prove it.** Run `pixi install --locked`, `pixi run --locked reproduce-offline` and follow [section 9](LIVE.md). Use `pixi run node cli.mts explain-fresh data/fresh/lfm3.jsonl circuit`. V4 removes the rounding from the model draft and succeeds. V5 misses that chance. On both models, v5 accepts local repairs in `seat` and `snap`. The second passes the public checks but fails the private cases. Savings include early stopping on cases that still fail. Not every avoided call becomes a correct solution.

**Separate from the score.** [Additional inputs](adr/fresh-challenge.en.md) found no errors in 16 passing answers on LFM3 and 18 on Nanbeige, each tested with 64 more inputs. That is 34 answers from several methods, including duplicates. [Log filtering](adr/fresh-budget.en.md) at the 10-second and 512-token limits finds 2 v5 successes on LFM3 and 5 on Nanbeige. [Simulation after seeing LFM3 results](adr/fresh-residual.md) that continues the search if check budget remains recovers `quote` and `circuit` on LFM3 with 89 additional checks. On Nanbeige there are no new successes even after adding 73 checks. The combined system duration is not measured. Secondary results do not add to the sample size.

**Limits.** One measurement per combination, short task families and 12 paired units per model. There is no frontier evaluation, money cost, energy or D4 proof yet. System success with fixed rules does not prove the ability to learn a policy by itself. The next test needs to freeze a continuation policy before running new repository tasks with a separate sandbox and measuring actual duration.

### Reproduction and stability notes

After measurement, 119 TypeScript tests, 11 Python tests and an independent audit pass on Windows. Seven analysis outputs are identical when reproduced from the source ZIP and two local copies containing working files. One separate `explain-fresh` call for LFM3 stopped with `Trace mismatch: check`. The next call succeeded. Five complete replays per profile produce identical `snap` demo text within each profile. Additional checks over 1,157 LFM3 checks and 1,109 Nanbeige checks match the log. The cause of the single failure has not been isolated. If it happens again, keep the log and investigate the difference before drawing conclusions. The evaluator, thresholds and values were not changed.

## Milestone 12 · V6 on eight snippets from two projects

**Question.** Can we keep all V4 successes and reduce time and tokens per solution? Seven strategies work on the same eight tasks, each once on two profiles. The [protocol](adr/v6.en.md) sets a descriptive condition before measurement. The [catalog](../data/v6/index.json) records plan digests, diagnostics and the [LFM3](../data/v6/lfm3.jsonl) and [Nanbeige](../data/v6/nanbeige.jsonl) archives. Data collection including device preparation and replay ran around 10:23–10:59 WIB, one model block at a time. CPU work including other local tests ran on the same machine. Time could be affected by background load.

**Execution.** Both profiles use Pi 1.12.0 without tools. All 112 trials finished without service errors or timeout. LFM3-1.7B BF16 uses 129 calls and Nanbeige4.3-3B NF4 104 calls. The prompt and first output are the same across the paths that call a model on the eight tasks for each profile. Zero calls means local rules are enough or the path is limited from the start. The [method](../src/v6/strategy.mts) does not choose solutions based on task ID or model identity. Profile, operators, grammar and search ceiling are set explicitly.

| Model | Path | Passed | Calls | New checks | Cache hits | Tokens | Task seconds | Seconds/solution | Tokens/solution |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| LFM3 | Pi | 0 | 8 | 0 | 0 | 2,134 | 61.730 | NA | NA |
| LFM3 | Retry | 1 | 30 | 25 | 5 | 9,975 | 227.172 | 227.17 | 9,975.0 |
| LFM3 | Retry + format | 3 | 28 | 35 | 9 | 9,191 | 202.328 | 67.44 | 3,063.7 |
| LFM3 | V4 | 6 | 28 | 171 | 9 | 9,191 | 222.895 | 37.15 | 1,531.8 |
| LFM3 | V5 | 4 | 24 | 175 | 7 | 8,115 | 191.524 | 47.88 | 2,028.8 |
| LFM3 | V6 local | 5 | 0 | 175 | 0 | 0 | 0.487 | 0.17 | 0 |
| LFM3 | V6 | 7 | 11 | 198 | 0 | 3,377 | 100.117 | 14.35 | 482.4 |
| Nanbeige | Pi | 1 | 8 | 0 | 0 | 1,881 | 37.961 | 37.96 | 1,881.0 |
| Nanbeige | Retry | 1 | 29 | 15 | 14 | 7,670 | 126.831 | 126.83 | 7,670.0 |
| Nanbeige | Retry + format | 4 | 20 | 18 | 18 | 5,443 | 111.089 | 27.77 | 1,360.8 |
| Nanbeige | V4 | 6 | 20 | 121 | 18 | 5,443 | 107.902 | 17.98 | 907.2 |
| Nanbeige | V5 | 4 | 19 | 159 | 18 | 5,216 | 102.094 | 25.52 | 1,304.0 |
| Nanbeige | V6 local | 5 | 0 | 175 | 0 | 0 | 0.459 | 0.17 | 0 |
| Nanbeige | V6 | 8 | 8 | 153 | 3 | 2,022 | 39.863 | 5.03 | 252.8 |

**Reading the cost.** Task seconds include failures and final verification. For each V6 variant add 0.350 seconds on LFM3 or 0.402 seconds on Nanbeige before dividing by the number of passes. For example (100.117 + 0.350) / 7 = 14.35 seconds for LFM3. The estimated break-even against V4 is one task for both profiles if the load is similar. Delivery within 10 seconds and 512 tokens without calibration rises from 0 to 5 on LFM3 and from 4 to 6 on Nanbeige. There is no billing or energy measurement. Model loading time and offline diagnostics are outside task duration.

**Quality and statistical limits.** LFM3 adds `py-lis` and Nanbeige adds `py-lis` and `js-progress` compared with V4. There is no per-task regression. The two-sided exact McNemar test for the main comparison gives p = 1.00 and 0.50. Against Retry there are six and seven wins without losses, p = 0.03125 and 0.015625. All tests are exploratory without multiple correction. There is no bootstrap interval for eight tasks. The comparison with Pi on LFM3 has no reference cost ratio because there are zero solutions. On Nanbeige V6 uses longer total time and more tokens than single-call Pi, with eight solutions compared with one. Distinguishing total cost and cost per solution matters when defending the findings.

**Mechanism contribution.** V6 solves `js-fit`, `js-progress` and `py-search` without calls in both blocks. Local search up to 56 candidates also passes `py-lis` at trial 17 and `py-pack` at 37. Beyond those five tasks V6 passes `js-center` and `js-wrap` on both models and `py-root` on Nanbeige. There is no separate ablation to disentangle the effect of each operator. V6 performs more new checks than V4 in both blocks. No candidate is filtered out by the second group after matching the first group, and no stop due to identical repetition occurs in the V6 path. Regression tests cover both mechanisms, but the live benefit of each has not been observed yet.

**Policy evaluation.** The [selection](../src/v6/evolve.mts) tests four operator orders on old tasks with public examples. The proposal prioritizes a wrapper over mutation. Both pass three of four tasks; the proposal reduces checks from 36 to 35. In validation, both orders pass one task but the check requirement rises from one to two. Rollback keeps the parent. The V6 results do not prove that automatic policy learning beats the parent rule. The scientific basis and trade-offs are discussed in the [research map](RISET.md).

**Failures and coverage.** On LFM3, four requests for `py-root` use 40.830 seconds and 1,274 tokens. The third draft divides the residual by y. The example x = 16, y = 8 needs 48 but the result is 6. No repair passes and the system returns to the first response that violates the format. A [separate check](adr/v6-integration.en.md) gives the same verdict as the main grading on all 112 answers. Only certain numeric expressions are placed into the original function. This test does not cover bug localization search or full project tests. These tasks and models do not yet show performance on frontier models or an advantage over external CLIs.

**Reproduction.** Follow [section 10](LIVE.md). The first full invocation stopped at the old test process `fresh-policy.test.mts` without details of the cause. All six of its cases pass when run alone. After the number of parallel Node test processes was limited to two, `pixi run --locked reproduce` passes on Windows with 147 Node tests, 23 Python tests, four audits, reports and slides. The cause of the initial failure has not been isolated. No evaluator, budget, log or value was changed to address it. Local tests do not ensure the status of remote CI.

## Additional verification · Separating archives from inference

- **Analysis.** The [manifest](../metadata/raw-sha256.json) records the revision and hashes of 26 logs together with companion files. `pixi run capstone` recomputes tables and charts from the audited summary. The main report source is in [capstone.qmd](../reports/capstone.qmd).
- **V6 prompts.** `pixi run prompt-audit` checks 129 LFM3 calls and 104 Nanbeige calls in the archives, covering all methods that call a model. The system message with Pi metadata contains 58 and 66 tokens if counted on its own. Recorded requests contain only one system message and one user message, without tools or external cache reads. This measurement is limited to the two models and that protocol. See [LIVE](LIVE.md) to recount with the local tokenizer.
- **Inference.** The CPU demo uses [two tasks](../data/cpu-study.json) and Qwen. GPU replication uses the [main plan](../data/v6/plan.json). Both store logs separately. One CPU demo does not prove that the scores of the two GPU models can be repeated.
- **Evidence that needs to be distinguished.** Record the commit, platform, exit code and log ID for each run. Check the CI history on the release revision and the peer report that follows the README yourself. Test results from older versions apply only to the revision tested.

## Next priorities

Test an adaptive initial search quota against the local control and V6 on new tasks. Freeze the design before opening scores. Examine the possibility of cutting calls without sacrificing draft repairs and measure latency again on an isolated device.

1. Extend matched controls to every strategy and new family. Freeze the design, D4 analysis and decision limits before touching the final set. Keep all failures.
2. Validate the Nanbeige INT4 path and the backend comparison on a machine that supports them. Test interactive queues with prompt length variation. The frontier budget stays locked.
3. Add real repository families, a general code sandbox, a SWE-bench Lite subset defined before measurement, full ablations and independent grading. There is no basis yet to conclude a scientific win.
4. Complete personal contributions, supervisor review and failure explanations before submission. External release only with the owner's permission.
