# Cost and time test of several CLIs with one local model

English · [Bahasa Indonesia](harness.md)

> Translation of the checksum-locked protocol record harness.md; the Indonesian original is authoritative.

Exploratory protocol before measurement on 30 December 2026. The tasks have been used before. This test measures the consequences of choosing a CLI and strategy on a specific text configuration. Testing repository edit workflows, tools, autonomous planning and frontier models is outside this experiment.

## Design and sources

Use the same [Nanbeige NF4](nanbeige.en.md) configuration, server, grader and limits. Each configuration uses Pi or another CLI in an empty directory per call. All tasks and methods are shuffled together with Fisher-Yates seed 1729. One model and one active request per GPU. Budget 180 seconds per task, context 4096 tokens, maximum 96 output tokens per request, greedy without thinking. Cap of four calls and 64 candidate checks for strategies that revise. Fixes are limited to one JavaScript expression.

1. Pi without tools uses one whole answer. Retry, Retry + format and v4 use Pi as the model path with the procedure in the [transfer plan](transfer.en.md). Different packages can spend different actual budgets.
2. Other CLI candidates enter the schedule if a non-interactive path is available that can use the local server and one turn without tools. Validate with synthetic replies before the freeze. Do not present this contract test as a model result. CLI versions, the final list and order are in `data/harness-plan.json`. All combinations that enter the plan must be reported.
3. [Claude Code](https://code.claude.com/docs/en/cli-reference) uses bare print mode and the Messages gateway. [OpenCode](https://opencode.ai/docs/cli/) uses standalone run and a Chat Completions-compatible provider. [MiniMax Code](https://github.com/MiniMax-AI/minimax-code) provides exec and a custom provider. [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) must meet the same requirements before it can be compared.
4. The operator instruction and task text are the same on every path. Additional messages belonging to the CLI remain part of the context, so quality can change due to the prompt. The working path is normalized to `/workspace`. In MiniMax lightweight, session context preceding the task in the user message is moved to the system message, accompanied by the operator instruction if not already present. Session metadata is normalized. There is no adjustment for task names. [HarnessTax](https://arxiv.org/html/2612.05657v1) motivates measuring actual input. [Pairing Matters](https://arxiv.org/abs/2610.32131) reminds that model interaction with the harness can change rankings.
5. One call means exactly one submission to the model. The proxy rejects tools, model switching and follow-up requests. A response at the length limit is still reported to the CLI as truncated. If the CLI fails to submit the same text, record an error and a failed value. Token usage received by the proxy is still counted. When unmeasurable, show NA for token aggregates.

## Evaluation

[DeepSeek Harness headless](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/bundle/headless/README.md) uses the local profile without tools, with a Chat Completions-compatible provider. Its built-in session reminder is moved from the second user message to the system context. The DSH catalog states an original architecture capacity of 524,288 tokens, because the DSH internal reserve leaves one output token if the catalog is narrowed to 4096. The server cap remains 4096 for all requests and 96 output tokens. The built-in MiniMax lightweight instruction directs work with tools to standard mode. This configuration can influence its answers. Context is sent as text and is not executed.

Report passing on all cases, number of calls and candidate checks, input and output tokens, wall-clock duration, server inference duration, time and tokens per successful task. Compute cost per success by summing all attempts including failures before dividing by the number that pass. Wall-clock time includes CLI launch, model process, communication and checking, outside server loading, initial version checks and downloading. The difference between server time and total time also includes testing and other processes. There is no frontier rate, energy measurement or rupiah conversion.

Compare v4 pairwise with each alternative on 12 tasks. Use win, tie, loss and exploratory two-sided exact McNemar tests. Do not conclude equivalence from a large p. Report separately if v4 is superior in quality but requires more time or tokens. One measurement per combination does not establish production efficiency. Repeating old tasks does not add independent families.
