# Protocol for comparison with Pi

English · [Bahasa Indonesia](confirmation.md)

> Translation of the checksum-locked protocol record confirmation.md; the Indonesian original is authoritative.

Prepared 30 December 2026 WIB before running the 12 confirmation tasks. This document, task identities, implementation hashes, order and budget limits are locked in `data/confirmation-plan.json`. This is a local record without a third-party timestamp. The experiment is limited to JavaScript expressions. There is no claim of SWE-bench results or population noninferiority.

## Decisions before measurement

1. The primary question is whether the pass proportion of TEOHE v3 reaches or exceeds Pi **in the sample** on the same model. A zero difference means a tie in the sample. A positive difference means more tasks are solved. Also show losses on individual tasks. The secondary measure is the difference against conditional retry. Do not swap the primary and secondary measures after the results are out.
2. Use exactly one greedy round, 12 new families multiplied by three strategies, with Fisher-Yates shuffling using seed 1729. All errors and timeouts count as failures. Do not stop the schedule when the target is reached. Once opened, this set becomes historical data for further development. Confirming a new version requires another set. [Dwork et al.](https://arxiv.org/abs/1506.02629) discuss the risk of adapting a method to results from a repeatedly used test set.
3. All paths use LFM3-1.7B BF16, local Transformers, Pi 1.12.0, without extensions, without tools, context 4096, maximum 96 output tokens per call. Each strategy gets a cap of four requests, 16384 tokens and 180 seconds per task, including verification time. Each turn is a separate inference. Compare the effective template and the first answer text across all three paths, including differing results. Record the similarity of the first revision prompt if needed.
4. Apply the [task protocol](confirmation-tasks.md) using the same evaluation for all three participants. The private grader stays outside the strategy. The initial pilot grader and the prompt for old tasks are unchanged. All worker responses are graded as whole text after Pi's standard trim. There is no substring extraction or answer repair by the researchers.

## Strategies and cost

- `pi` uses one response following the project baseline. The four-call limit does not change the standard behavior being tested. The results apply to the Pi configuration without tools in this project.
- `retry4Plain` requests a revision after the public tests fail, up to four worker responses. It stops when it passes. Each revision receives the task, the latest draft and its feedback.
- `teohe3Plain` keeps an initial response that already passes. If it fails, give the first revision the same as the retry control. After two failures, the selector receives feedback and examples of how to classify errors. A valid digit selects one limited policy. The controller checks both branches of the change in QuickJS. The fourth worker writes a new expression. On an invalid proposal, the controller uses a fixed instruction for format errors or the standard revision for other errors. This recovery is reported separately from the selector's benefit. When the public tests still fail, return the first answer. State is reset for each task.

This setup adapts the separation of controller and policy change from [Exo](https://arxiv.org/html/2611.00463v1). Selecting a limited instruction does not yet cover free program changes. [Wang et al.](https://arxiv.org/html/2607.12227v4) motivate revision control under the same cap. The actual number of calls and cost differ. The effect of instruction selection cannot be fully separated from differences in how the last opportunity is used.

## Analysis

Prioritize the pass proportion over all public and private tests per task. Show win, tie and loss pairs. Report descriptive 95% bootstrap intervals with 10000 resampling per task using seed 1729 and two-sided exact McNemar tests on non-tied pairs as an exploratory diagnostic. Show NA when the information is insufficient. [Fagerland et al.](https://pubmed.ncbi.nlm.nih.gov/23848987/) discuss the conservatism of exact methods. The tasks are deliberately designed and small in number. There is no claim of significance, population equality or a final D4 decision. Check calls, time, tokens including failures per success and the stage where the answer originates. Money and energy costs are not measured.
