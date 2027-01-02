# V6 · Four numerical transitions from QuixBugs

English · [Bahasa Indonesia](v6-py.md)

> Translation of the checksum-locked protocol record v6-py.md; the Indonesian original is authoritative.

## Reason for choosing tasks

[Lin et al., SPLASH Companion 2017](https://doi.org/10.1145/3135932.3135941) introduced 40 programs with one-line bugs in Python and Java versions. We chose four Python functions whose local bugs can be expressed using at most two numbers. This selection was made before observing V6 results. There is no access to the reference solution tree. The programs were not chosen randomly from all of QuixBugs.

The aim is to test how the harness handles previously published bugs while maintaining safety restrictions. The model gets a transition description and an initial expression in a JavaScript arithmetic dialect. QuickJS runs the model proposal with restrictions in the [sandbox](../../src/sandbox.mts). The original Python files are only used as origin data. The model does not locate the bug, edit the Python project, or run official QuixBugs tests. The results must be called **transition tests adapted from four QuixBugs programs**.

## Origin and meaning of transitions

All files come from [QuixBugs at revision 4257f44](https://github.com/jkoppel/QuixBugs/tree/4257f44b0ff1181dedaedee6a447e133219fcebf/python_programs) with the [MIT license, James Koppel](../../data/v6/py/LICENSE). The files are copied without changes. The [integrity test](../../tests/v6-py.test.mts) checks the SHA-256 of the four sources and the license before release. Reproduction from the archive uses local copies.

| ID | Source file | Part tested | Risk if wrong |
|---|---|---|---|
| py-search | [find_in_sorted.py](../../data/v6/py/find_in_sorted.py) | New lower bound when the target value exceeds the value at middle index x and the exclusive end bound y | Search on one element can repeat the same state |
| py-lis | [lis.py](../../data/v6/py/lis.py) | Update of the length record x after a new value extends a subsequence with prefix length y | The record drops even though a longer subsequence still exists |
| py-root | [sqrt.py](../../data/v6/py/sqrt.py) | Magnitude of the residual for input x and root approximation y before comparing it with the tolerance | Iteration can continue even when the approximation is already correct |
| py-pack | [knapsack.py](../../data/v6/py/knapsack.py) | Feasibility of adding an item of weight x to a subproblem of capacity y, expressed as 0 or 1 | The boundary condition rejects an item that actually fits |

On knapsack, the old condition is a strict comparison. We express it as a difference value clamped between 0 and 1, equivalent for positive integer weights and capacities. On the root task, for x ≥ 1 and positive y, the absolute error against the root equals the absolute residual divided by the sum of y and the root of x. Since the divisor is at least one, a residual not exceeding the tolerance is enough to guarantee the error bound on this domain. Other formulas that directly satisfy the root approximation contract without computing the residual are outside the local task.

## What is verified

[Ye et al., Journal of Systems and Software 2021](https://doi.org/10.1016/j.jss.2020.110825) found many patches that pass tests but are not generally correct while studying QuixBugs. Each projection in [py.mts](../../src/v6/py.mts) separates three development examples, three validation cases and eight private cases. All fourteen input pairs per task are different. Regression checks that the original expression fails, the reference expression passes, and an expression deliberately matching only the six non-private examples is rejected. That reference exists only in the test code.

Run `pixi run --locked node --test tests/v6-py.test.mts` after installing dependencies. Additional tests generate traces from search on a sorted array, subsequence records with dynamic programming, Newton iteration and a knapsack table compared with enumeration of all subsets. The traces check the projections with the reference expressions in QuickJS. These tests do not add score or revision opportunities for the model.

## Limits and action on failure

All four sources are in one repository that was also used for other tasks in the previous study. The knapsack boundary condition mathematically overlaps with the threshold task in the old study. Four new IDs do not guarantee four independent families or novelty for the model. Numerical tests do not prove the correctness of the whole program. If the source hash or reference checks fail, stop interpreting the study and inspect the difference. Changes to cases or rules require a new study version so old results remain auditable.
