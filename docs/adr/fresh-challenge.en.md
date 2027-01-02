# Additional checks to find counterexamples

English · [Bahasa Indonesia](fresh-challenge.md)

> Translation of the checksum-locked protocol record fresh-challenge.md; the Indonesian original is authoritative.

Diagnostic procedure written 30 December 2026 WIB while LFM3 was running and before opening the scores. Not listed in the main freeze. It does not change the official score, drafts, grader, budget or strategy decisions. Its purpose is to test the risk of passing due to limited case coverage, as discussed in [EvalPlus](https://arxiv.org/abs/2305.01210) and [Smith et al.](https://squareslab.github.io/materials/SmithOverfitting2015.pdf).

Every final answer that passes 3 public examples and 8 private cases is re-tested separately in QuickJS. The [deterministic generator](../../src/fresh/challenge.mts) creates 64 inputs per task with absolute value of x between 130 and 193. Each input pair differs from all official cases on that task. There are 768 additional inputs for 12 tasks with the same domain in every method and model. Testing stops at the first counterexample for each answer. Store the first example and the number of answers checked in `summary.json`, field `diagnostic` per profile.

On job scheduling, check the eight ways to place three jobs on two workers. For the cubic polynomial derivative task, use a five-point central difference with step one. For rounding, enumerate positive multiples together with zero and keep the smallest on a tie. For divisibility and window, compute one by one. Other tasks use a direct formula or string transformation. The public and private tables are not inputs to the model's choice. The [regression test](../../tests/fresh-set.test.mts) compares all additional results with the reference expression and checks input disjointness.

As a synthetic example, on the seat task, a formula that clamps the seat number at 1200 still passes the official cases. Seat number row 130 column 1 should be 1549 so that formula is rejected on the additional check. This synthetic example tests the diagnostic tool and does not enter the AI statistics.

This method only takes the idea of test expansion from EvalPlus. The inputs are designed manually and do not follow the user distribution. An answer passing all cases can still be wrong. The companion grader is in the analysis process and the additional testing time does not enter the live duration.
