# Confirmation tasks and grader separation

English · [Bahasa Indonesia](confirmation-tasks.id.md)

## Decision 30 December 2026 WIB

The question tested is whether the changes selected on three development tasks remain useful for new tasks. Before looking at model responses on this set, we separated 12 JavaScript expression repair tasks into 12 families. Each task has three public examples and eight private cases. The task author used variations of operations, error forms and domain boundaries. There are single-operation problems, compositions of several steps and functions whose behavior changes at a particular threshold. All tasks must enter the measurement. There is no filtering based on model success.

The instruction format, list of valid operations, function shape, success rules and QuickJS environment follow the pilot. The pilot set and grader remain intact. `src/confirmation/problems.mts` contains the descriptions and public examples. The controller sends only the result of `exposed(task)` to the strategy, then provides feedback from the public examples through `ctx.check`. `src/confirmation/grade.mts` rejects a replaced task, runs the final answer with `inspect` on the combined set of all cases and returns a single boolean value. Only the controller may call this grader.

## Reason and consequences

[EvalPlus, Liu et al.](https://arxiv.org/abs/2305.01210v3) show the risk of model rankings changing when test coverage is expanded. Eight private cases per task target relevant domain boundaries, including zero values, equality, signs and branch changes. The expected results were tabulated before measurement. The reference implementation exists only in the software development tests. This project adopts the principle of expanding coverage. There is no claim of running a test generator or replicating EvalPlus scores.

[Pairing Matters](https://arxiv.org/pdf/2610.32131v1) motivates comparison on the same task workload for each model and harness pair. When comparing Pi and a candidate, compute the difference on each task. Treat one task as one unit of observation. Eleven checks per task determine one right-or-wrong score. Counting the checks as eleven independent tasks would wrongly inflate the reported sample size.

Repeating pilot tasks is cheaper, but it can give an advantage to changes that adapt to those tasks. Conversely, new tasks require additional inference as well as eleven Wasm contexts if all cases pass. The grader stops at the first failure it finds. Verification cost is counted on all paths. A strategy change after the confirmation results are opened requires a separate set for the next test.

## Checks before measurement

```powershell
pixi run node --test tests/confirmation-problems.test.mts
pixi run biome lint --diagnostic-level=warn --error-on-warnings src/confirmation/problems.mts src/confirmation/grade.mts tests/confirmation-problems.test.mts
```

All three tests pass on Windows, including verification that the initial code always fails the public examples and that every reference repair passes twice. The test also builds one expression that deliberately matches only the public input in each task. All those expressions pass the public examples and are then rejected on the private tests. The strict TypeScript check and targeted lint pass. These results validate the test apparatus, while model quality is measured in a separate experiment.

The following SHA-256 values use `fileHash` from `src/manifest.mts` with LF normalization before inference.

| Source | SHA-256 |
|---|---|
| `src/confirmation/problems.mts` | `38d9b02a953f794ef73a6682924d8fb5beb7bd3a7afcf8071c4f42541d84bd07` |
| `src/confirmation/grade.mts` | `816b97ee461d349fec2eca7a75a73c0414a62c6f433af9575b20aaeaf7cf7be8` |
| `src/sandbox.mts` | `32ac69ea0afa9d52668f5cc00462dbf283bc7a5b49e92404a7535fbadf36cc09` |

If the manifest and the contents differ, or an error is found in a task, stop interpreting the scores and store the archive together with a note of the problem. Reuse the version bound to the manifest for replay. Task corrections must enter a new version and be tested against all comparators.

## Limits

Tasks were written with AI assistance and use the same input types and language limits. Different family names do not guarantee statistical independence. The tasks were chosen deliberately and do not represent all software development work. Limited cases can miss wrong answers outside those inputs. The private cases are separated from model access during the experiment, but are visible to readers of the code for audit. There is no third-party validation or external registration yet.
