# Model isolation and V6 reproduction evidence

English · [Bahasa Indonesia](verified-reproduction.id.md)

Decision 30 December 2026. Keep the frozen V6 protocol and separate archive evidence, CPU tests and GPU replication. Measure the messages actually sent. Keep cost and time limits when comparing strategies.

## What can carry over from an old model?

[Pi](../../pi.mts) uses a temporary directory per call and disables sessions, context files, extensions, skills, templates as well as built-in tools and MCP for this path. The [text adapter](../../src/portable/adapter.mts) checks the system and user message pair. The [controller](../../src/v6/trial.mts) creates an answer cache per trial. The model KV cache applies within one request. The [inference process](../../live/v6.py) starts separately for each profile. Retry may include public test results in the next request on the same task. All user prompts are matched against send events during the audit.

What is shared is the search rules, task sources, calibration on earlier training, limits and grader. This can introduce domain or model bias that affects the initial design even if the session is truly empty. The proposed operator order in the V6 calibration was rejected in validation. Current evidence supports limited adaptation, not yet continuous self-improvement. Clearing the directory does not remove design bias.

## System message cost

The [isolation tests](../../tests/test_prompt_isolation.py) and [audit](../../scripts/audit_prompts.py) check messages, model, cache reads, tool lists and token counts in the log. To recheck with the original tokenizer, prepare the backend and checkpoint according to the [live guide](../LIVE.md), then run in PowerShell.

```powershell
pixi run --locked prompt-audit
.local/infer/Scripts/python.exe scripts/audit_prompts.py --tokenize lfm3
.local/nan-infer/Scripts/python.exe scripts/audit_prompts.py --tokenize nanbeige
```

| Model in the archive | Core instructions | System message including Pi metadata | All calls | V6 strategy calls | V6 system tokens divided by V6 input tokens |
|---|---:|---:|---:|---:|---:|
| LFM3-1.7B | 19 | 58 | 129 | 11 | 638 / 2,484 ≈ 25.7% |
| Nanbeige4.3-3B | 19 | 66 | 104 | 8 | 528 / 1,826 ≈ 28.9% |

Both tokenizers count the same instructions. Pi adds the model identity, provider and working directory. System message tokens are counted separately without the conversation template. Those percentages only indicate scale. Marginal savings must be measured by re-rendering the full input, then running paired experiments. Money cost also requires pricing, cache policy and output tokens for each provider. There are no tool definitions in these 233 requests. The current filter tests message structure and agreement with the trace, not safety against every possible leak.

## Why not separate all tools or add instruction files?

Moving to Markdown without changing the sent text does not save tokens. Keep the core instructions short. If developing a repository agent, store long knowledge in versioned documents and retrieve relevant parts when needed. Record the hash, the selected text and the cost of reading it. Keep one tested tool catalog with permissions matching the task and capability. Separate working directories, memory, credentials and caches by model, revision, task and session. Use new sessions by default. Migrating a policy from another model needs separate experimental treatment.

[Pairing Matters](https://arxiv.org/abs/2610.32131) tests the effect of combining models and lightweight agents. [HarnessTax](https://arxiv.org/abs/2612.05657) compares components separately, including cost. Both are preprints with different tasks. The results motivate testing interactions, without predicting a V6 winner. In this study the task is limited to one expression, context 4,096, at most 96 output tokens per request, at most four calls and 64 candidates. Frontier models may instead be limited by answer space and the absence of tools. Local checks can also waste time or stop the search when public examples pass too early.

For future studies, freeze tasks from other repositories before seeing results. On each model, compare new sessions with and without policy transfer. Test minimal prompts and optional instructions separately. To test tools, provide the same permissions to all strategies in each condition and record actual use. Randomize order, repeat measurements, report error, time, tokens and paired success. Model-specific policies add maintenance cost and the risk of overfitting. Apply them only after validation outside the calibration data.

## Evidence that can be checked

The [capstone rubric](https://khanlab.bio/cbio7501-f26/assessment/capstone-rubric.html) emphasizes repeating the main results from a clean copy. The [ML Test Score](https://research.google/pubs/the-ml-test-score-a-rubric-for-ml-production-readiness-and-technical-debt-reduction/) motivates testing data and infrastructure separately from model quality metrics.

- [Archive analysis](archived-inputs.md) verifies the data, reruns the grader and generates Quarto reports from recomputed statistics. Reading the HTML alone does not test reproduction.
- The CPU demo uses [two fixed tasks](../../data/cpu-study.json) and seven strategies on Qwen. Download size and CPU time add CI load. Logs, inference evidence, protocol validation and accounting checks are newly created outside the archive. These results are not used to compute LFM3 or Nanbeige scores.
- [Full replication](../../scripts/reproduce_full.py) checks backend versions and weights, creates new logs and compares task and strategy pairs. Success requires matching experiment identities and the absence of process errors. Different scores are still reported. Two failures with different causes are not considered a match. If the process fails after a complete log is saved, an independent audit is still required and the original process status still affects the exit code. Log audit mode called later cannot know the original process status. Keep terminal output together with the report.

Key files and checksums detect differences in the components checked. Local evidence does not yet replace CI on the release revision and peer reproduction reports. Time limits, driver versions and system load can change durations or cause verification errors. Do not select only the runs that pass.
