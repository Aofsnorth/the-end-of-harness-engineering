# V6 · Checks inside the original function

English · [Bahasa Indonesia](v6-integration.md)

> Translation of the checksum-locked protocol record v6-integration.md; the Indonesian original is authoritative.

Decision 30 December 2026 WIB. The main measurement has already started. The specification of the additional checks is locked before reading scores. The file `data/v6/integration.json` contains the checker source fingerprint and this decision. Separation from `plan.json` preserves the record of decision time. Both are matched with the catalog when building reports.

An expression that matches some examples can be wrong when used inside a loop or on another number range. [EvalPlus](https://arxiv.org/abs/2305.01210) tests the idea of expanding case coverage. [Ye et al.](https://doi.org/10.1016/j.jss.2020.110825) discuss the risk of over-matching in program repair. To test this risk, send every final answer without score filtering to the [Phaser checker](v6-phaser.en.md) or the [QuixBugs checker](v6-python-integration.en.md). Each has eight scenarios per task. Infrastructure errors during inference are recorded as failed with zero tests. Checking stops at the first failure of each answer.

- The Phaser and QuixBugs columns count the number of functions that pass all additional checks on their respective projects.
- The intersection counts tasks that pass the main grader and the additional checks. Also report the identity of tasks that fail. Passing only the additional checks does not add to the main score.
- This cost arises during offline analysis. Results are not used to select candidates, tune parameters, repeat inference or replace the main grader.

The advantage is that the impact of an operation on the function flow can be traced. The limitations include the already known change location, dependency wrappers, interpreter restrictions, manually selected functions, and possible overlap of intermediate values. There is no process for building the whole project, navigating the repository or running the full upstream test suite. This is an additional exploratory diagnostic. Run `pixi run --locked analyze` and see `integration.results` on both V6 entries in `data/derived/summary.json`.
