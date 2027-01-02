# New tasks for comparison with retry

English · [Bahasa Indonesia](transfer-tasks.id.md)

## Decision 30 December 2026 WIB

Previous test results were already known when designing the next strategies. We separate 12 new tasks into 12 task families with names and purposes different from earlier training, pilot and confirmation. All tasks were created with AI assistance before inference on this set. Selection was based on variation in operations, formula composition and domain limits. No tasks were filtered based on strategy or model performance. For evaluation, include all tasks and retain every failure.

[Dwork et al.](https://arxiv.org/abs/1506.02629) discusses the risk of tuning a method to a test set opened repeatedly. [Wang et al.](https://arxiv.org/abs/2607.12227) motivates separating tasks and revision baselines with comparable inference quotas and feedback. After results are opened, use another set to test versions developed from these results.

## Tester separation

Each task has an initial function that fails the public examples, three public examples and eight private cases with distinct input pairs. The prompt format follows the earlier study. Strategies only receive the description through `exposed` and public feedback through the controller. `gradeTransfer` checks the task identity, then calls the same sandbox for all eleven cases. The tester only returns a boolean on valid tasks. Reference solutions are stored in regression tests outside the inference path.

[Liu et al. in EvalPlus](https://arxiv.org/abs/2305.01210) explains how test coverage affects conclusions about generated code. Our choice extends checks with boundary cases and values outside the public examples while keeping the checking load small. To keep exact numerical comparison, fractional results in the selected cases can be represented exactly in binary. This approach does not yet include EvalPlus-scale automated testing.

## Evidence and limits

The `pixi run node --test tests/transfer-problems.test.mts` command passes all three tests before inference. All initial functions fail the public check and every reference solution passes twice. For each task, the tests also add a zero-valued term only at x values in the public examples. All 12 of those constructed answers pass the public examples and then fail the private cases. That test measures tester behavior. Model capability scores come from separate trials.

| File | SHA-256 before inference |
|---|---|
| `src/transfer/problems.mts` | `c5d590ef47e3ff02f537f45207804892444682f89432578ca7f16e0d0b20ebdc` |
| `src/transfer/grade.mts` | `5d322952333a8a72aaec64e82353d651982b5ce8142a98123486f7d02b3e8c40` |
| `tests/transfer-problems.test.mts` | `3952bb0b4b0594865abbedc43613f88864448d77dd09e9f45c75f92c2d679e2a` |

Different family names do not guarantee statistical independence. The tasks share the same language and function shape. Eleven cases do not yet prove correctness over the whole domain. Private files can be read after publication for audit, so separation only applies to workers during measurement. There is no third-party grading. If there is a task error or hash mismatch, keep the record, suspend conclusions and apply the correction in a new version with all baselines.
