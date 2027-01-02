# Measuring the additional benefit over retry

English · [Bahasa Indonesia](transfer.md)

> Translation of the checksum-locked protocol record transfer.md; the Indonesian original is authoritative.

Local protocol 30 December 2026 WIB before measuring the new set. The code, grader hashes, matrix, two profiles and seed are stored in `data/transfer-plan.json`. This is a model-assisted program repair experiment that uses search rules made by the researchers. There is no weight optimization. Private tests are not available to the strategy.

## Question and priority

Does TEOHE v4 solve more tasks than retry on 12 new JavaScript expression tasks? Measure each model separately. A positive proportion difference means a win in the sample, zero a tie and negative a loss. Report all three predetermined comparisons. Do not select one model or one best run. This test does not prove universal superiority and does not evaluate the whole TEOHE architecture. The v4 name refers to a strategy variant in the local release.

- LFM3-1.7B is the main model already used since the pilot. Qwen2.5-Coder-0.5B-Instruct is a transfer check on another tokenizer, architecture and template. Qwen is a separate addition. The Nanbeige INT4 measurement is not yet available.
- All model paths use Pi without tools, Transformers BF16, greedy, 4096 context, 96 output tokens, one active request, at most four calls, 16384 tokens and 180 seconds per trial. Time includes public inspection, candidate generation and final testing. Model loading time is outside the trial. The initial text test only checks that the service produces text.
- Shuffle 48 combinations per model with Fisher-Yates seed 1729. Each task-and-method pair is measured once. The schedule is identical across models. Run LFM3 then Qwen, one model active per GPU. Do not stop measurement after reaching the target. All errors are reported as failures. The tasks are composed separately, see [task selection criteria](transfer-tasks.md).

## Methods

1. `retry4` uses the same function as the previous baseline. An answer that passes the public examples stops the request. If it fails, the next request contains the task, the last answer and the development results. After the fourth failure, the initial answer is returned.
2. `formatRetry` adds a deterministic format limit. If the raw response fails, take the first expression before the separator defined in the code. Remove code wrappers and a leading return word if present. Do not choose an arbitrary line based on test results. If the formatting result fails, the revision prompt still uses the raw text and feedback. All original output is stored.
3. `teohe4` runs the second mechanism. Only after all responses fail, test one-step changes from the worker draft and the task's initial expression alternately. Operations include changes to an operator, variable, rounding function, one-unit boundary and absolute value. The first candidate that passes the public examples is submitted to the independent grader without private feedback. There is no answer table, branching based on task name, or model selection in the strategy.
4. `searchOnly` applies the same search only to the initial code, without a model. This is the comparator for checking the contribution of human-designed rules. Its results are reported separately and are not counted as model calls. Execution is repeated on both schedules to measure time and consistency.

All methods have a limit of 64 development checks per task, including up to 56 unique mutations. The actual number of checks can differ. Initial function checks and final evaluation are the same for all methods, outside the 64 steps. There is no replacement of the evaluator for the old experiments. The new variants form a patch before evaluation, so the results measure the complete system. Improvement can arise from formatting or local search. The second and fourth controls separate those two factors. Code that passes public tests can still be wrong on private cases.

## Sources and analysis

[Synthesize, Execute and Debug](https://arxiv.org/abs/2007.08095) inspires the sequence of generating code, testing and fixing. This research uses fixed operations without training a repair network. [Smith et al.](https://squareslab.github.io/materials/SmithOverfitting2015.pdf) support separate tests to check overfitting. [Wang et al.](https://arxiv.org/html/2607.12227v4) underpin revision control and the separation of development examples. [Pairing Matters](https://arxiv.org/abs/2610.32131) is the reason for measuring strategy and model interaction.

The primary comparison is v4 against retry. The additional comparisons are v4 against retry with formatting and search without a model. Report the proportion difference per task, win, tie and loss pairs, 95% bootstrap with 10000 samples per task and exploratory two-sided exact McNemar tests per model. If all differences are the same, bootstrap intervals are not shown. Show the time cost, tokens including failures, number of public tests and the role where the answer was found. Do not treat the two models on the same tasks as 24 independent families. This protocol does not cover proving D4 noninferiority, unrestricted repository repair or generalization to all models.
