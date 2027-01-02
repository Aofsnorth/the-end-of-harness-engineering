# Using remaining public checks after the v5 experiment

English · [Bahasa Indonesia](fresh-residual.id.md)

**Development analysis after seeing the LFM3 results.** This code was written after examining the LFM3 results and before opening the Nanbeige results, on 30 December 2026 WIB. There are no additional model requests. These numbers are separate from the main measurement. Both models use identical tasks, so Nanbeige here also cannot serve as validation on a new family.

On LFM3, v4 solved two tasks that failed on v5 by editing the model draft. V5 still has development checks left over. [Synthesize, Execute and Debug](https://arxiv.org/abs/2007.08095) motivates reusing a failing program as the starting point of a repair search. Here the search uses the v4 mutation operators without training a new network.

The [continuation module](../../src/fresh/residual.mts) only receives the draft, the parent answer and the public observations already available. It stops if an answer has already passed the public tests, if no draft is available or if the budget is exhausted. If there is no correct public answer yet, use the remainder of the 64 checks to test one-step mutations of the draft's initial expression in turn. Ignore expressions that are exactly the same as one already checked. Take the first solution that passes the public tests or return the v5 answer. Service errors remain failures. The same final grader only judges after the decision. The search does not receive private results or diagnostics. The algorithm cannot correct cases that already passed the public tests.

Run `pixi run --locked reproduce`. Inspect the `residual` field of studies with the `fresh-` prefix in `data/derived/summary.json`. The record covers new candidates, cumulative checks per task, grader scores, and additional counterexamples if any are found. Time is null because the combined wall-clock duration and the possibility of exceeding the deadline have not been measured. There is no claim of savings or method ranking based on simulation. The next live experiment must freeze this rule before opening other tasks, measure new checks and duration, and keep a control group.
