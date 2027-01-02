# Additional integration test inside Phaser JavaScript functions

English · [Bahasa Indonesia](v6-phaser.md)

> Translation of the checksum-locked protocol record v6-phaser.md; the Indonesian original is authoritative.

Additional procedure composed 30 December 2026 WIB after the V6 study freeze, without opening inference results to design cases. Its results are separate from the main score. There are no model calls, task repetitions, candidate changes or feedback to the agent. The additional analysis cost is outside task completion time.

## Question and method

Does the final expression remain correct when it enters the function branch that is the origin of the task? [BugsJS](https://ieeexplore.ieee.org/abstract/document/8730197) motivates checking on the buggy revision. [EvalPlus](https://arxiv.org/abs/2305.01210) motivates additional input checks to detect answers that are only correct on specific examples. The application here covers four functions from one project. These numbers are not identical to the benchmark results of those two studies.

Each [source file](v6-js.en.md) must match the SHA-256 specified in the [adapter](../../src/v6/phaser.mts). The function sought must have exactly one replacement location. The change is made in memory and inserts a call to the arithmetic function of the candidate answer. Each scenario runs in a new QuickJS WebAssembly context with a 2 MiB memory limit, 128 KiB stack and 100 ms interrupt checks. Interrupt checks are cooperative. No Node objects, host machine access, filesystem or network are given to the candidate expression. A function named `require` inside the VM only returns minimal implementations for three known dependencies.

| Function | Additional test coverage | Interpretation limit |
|---|---|---|
| GetCenter | Horizontal center, new output object and reused object, vertical result when the top edge is zero | Vertical coordinate errors for other top edges are not fixed. |
| FitOutside | Size, ratio, object identity and position when the source is at the origin. Two regression tests use the wide branch that is untouched. | The source is always one unit high. Shifted source positions are not assessed. |
| FromPercent | Range value at progress 3/8, including two regressions with a lower bound of zero | The adapter pins progress 3/8 according to the task definition. That expression does not restore the general function for other percentages. |
| Wrap | Upper bound, interior and out-of-range cases. Distances are computed against three different track origins. Two tests check the original modulo branch. | Integers with positive track length. |

Each task has eight additional scenarios outside the public examples, validation cases and main private cases. Some scenarios call the function more than once to check additional properties. The `tests` field counts scenarios tried up to the first failure, including those that fail. An expression is rejected at the format stage before entering the VM if it violates the grader contract. For expressions that enter the VM, execution errors and wrong results are distinguished. Corrupt source files or foreign task identities stop the analysis. Passing only means all additional scenarios for that scope pass. This does not yet prove a patch can be directly accepted by the Phaser project.

## Reproduction

```sh
pixi run --locked node --test tests/v6-phaser.test.mts
```

The [regression test](../../tests/v6-phaser.test.mts) checks the four buggy expressions and references, rejection of foreign formats, and one example deliberately limited to a narrow domain. That example passes all official inputs but fails on a larger horizontal center case. The synthetic example is used only to test the checker. To disable this diagnostic, remove the integration stage from the additional analysis without changing the main grader or running the model again.
