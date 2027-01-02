# Four historical JavaScript bugs from Phaser

English · [Bahasa Indonesia](v6-js.md)

> Translation of the checksum-locked protocol record v6-js.md; the Indonesian original is authoritative.

30 December 2026 WIB. All four tasks use function snippets at the parent revision just before a fix in [Phaser](https://github.com/phaserjs/phaser). There are no injected bugs. The selection is deliberately limited to numerical calculations with two inputs that can be expressed in the TEOHE grader grammar. All tasks come from one project. Treat the results as a study of four behavior projections, with possible dependencies between tasks.

| Task | Bug and publisher fix | Behavior part checked |
|---|---|---|
| `js-center` | [GetCenter](https://github.com/phaserjs/phaser/commit/44a29197748d7c7714452c1182b341216815bb7b) | The horizontal component of a rectangle center with left edge x and right edge y. The output is an object projected to one coordinate. |
| `js-fit` | [FitOutside](https://github.com/phaserjs/phaser/commit/e342480ca49de5b1190400ded8af07c5a2e8fa11) | Scaled height for a source of size x × 1 and target ratio y. The condition x ≥ y ensures the wrong branch is executed. Position changes in the same commit are not tested. |
| `js-progress` | [FromPercent](https://github.com/phaserjs/phaser/commit/cbf3957a33a36a85abd5f8ab5eab911a7949b447) | The coordinate at a fixed fraction 3/8 within the range from x to y. The range may start at a negative position. |
| `js-wrap` | [Wrap](https://github.com/phaserjs/phaser/commit/b4849cf4f11540f92d7cca212d16a458ac1a39f4) | Exact behavior at the upper bound of the wrap. The range starts at zero with an exclusive bound y. Input x is limited from zero to y including both ends so the early-return branch can be tested. |

## Reason and evidence

[BugsJS, ICST 2019](https://ieeexplore.ieee.org/abstract/document/8730197) pairs JavaScript bugs with revisions and re-runnable tests. We adapt the principles of origin tracing and dynamic verification. These tasks are self-made and are not part of the official BugsJS set. We checked the publisher's changes to understand the contract. Model calls only receive the task and a limited version of the buggy function. The source function name, reference file, private inputs and publisher fix are not inserted into the prompt.

Each task has 3 public examples, 3 validation cases and 8 private cases, with input pairs that are disjoint within the task. Fractional numbers can be represented exactly in binary. The [test](../../tests/v6-js.test.mts) checks the fingerprint, runs the buggy JS snippet in QuickJS without network or access to the host machine, then matches all 56 outputs with the buggy projection. The test adapter provides the minimal contract for value clamping, dimension ratio, points and object resizing. This is not a full execution of the Phaser project. The reference function in the test file must pass all examples and each initial function must fail on every input part. If the fingerprint or projection equality fails, cancel the measurement and review the source before composing a new study.

```sh
pixi run --locked node --test tests/v6-js.test.mts
```

## Origin and license

The [source index](../../data/v6/js/sources.json) records the fixed revision URL, download SHA-256 and local copy SHA-256. Normalization only uses LF, removes trailing whitespace, and uses one line ending at the end of the file. Revisions that use an identical license share one copy. Copyright Richard Davey, Photon Storm Ltd., respectively under [MIT 2018](../../data/v6/js/license.txt) and [MIT 2020](../../data/v6/js/LICENSE.md). Additional copyright notices are retained according to the source files.

These tasks do not measure bug location search, editing multiple files, full repository repair, or generalization to other projects. Open history may also have been seen during model training.
