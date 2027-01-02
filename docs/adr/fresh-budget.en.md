# Additional analysis for time and token limits

English · [Bahasa Indonesia](fresh-budget.md)

> Translation of the checksum-locked protocol record fresh-budget.md; the Indonesian original is authoritative.

Formulated 30 December 2026 WIB after the LFM3 launch, before opening the scores of both models. This is an exploratory diagnostic outside the main protocol. It does not change the policy, GPU budget, tasks, evaluator or decision rules that are already frozen.

[AI Agents That Matter](https://arxiv.org/abs/2407.01502) motivates reading quality and cost together. [BATS](https://arxiv.org/html/2511.17006v2) distinguishes the ability to plan based on the remaining budget from mere quota enforcement. Here we only filter final results that have been submitted. This measurement does not test model behavior if given different limits from the start.

For each method-and-model pair, count how many of the 12 tasks **pass and are submitted** under both of the following limits inclusively.

| Scenario per task | Maximum duration | Maximum total input and output |
|---|---:|---:|
| Short | 10 seconds | 512 tokens |
| Medium | 30 seconds | 1,024 tokens |
| Full | 180 seconds | 16,384 tokens |

The first two scenarios are illustrations chosen for the demo, without a claim that the thresholds are optimal or represent production. The full scenario must return all successes. Errors, unmeasurable usage, failed answers and late responses count as zero. Count each completion once, even if several drafts were checked. Duration is the time until the final check, including all revisions. There is no early cancellation, rupiah estimate, replacement of the final answer with an earlier draft or additional inference. The filtering does not tell how long the device would work if cancelled earlier.
