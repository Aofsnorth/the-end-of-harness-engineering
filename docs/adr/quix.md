# Porting the maximum subarray task

English · [Bahasa Indonesia](quix.id.md)

Input from [QuixBugs](https://github.com/jkoppel/QuixBugs/blob/4257f44b0ff1181dedaedee6a447e133219fcebf/python_programs/max_sublist_sum.py), copyright James Koppel, is included with the [MIT license](../../data/quix/LICENSE). Fetching accesses only the buggy file and the license. The script checks the hashes of both. No reference answer tree is fetched.

At each position in the array, x must state the largest sum of all suffixes up to that position, including the empty suffix. The initial version keeps adding the new value and carries the old loss into the next step. The local challenge only replaces the expression that updates x. The JS code still controls the loop and the overall maximum. Private cases are built by computing each suffix explicitly. If every transition produces the same value as a separate computation from scratch, then the whole state sequence is valid for that input.

```sh
pixi run node cli.mts quix check
pixi run node --test tests/quix.test.mts
pixi run node cli.mts quix replay data/raw/quix-lfm3.jsonl
```

The `quix fetch` command only fetches the two missing files and rejects mismatched checksums. The `quix live NAME` command requires a local server. Tests cover the red initial state, a trusted repair twice, overfitting and rejection of score manipulation. Choosing this port sacrifices fidelity to the full Python task for the isolation of one expression. These results cannot be stated as an official QuixBugs score. The study by [Ye et al.](https://arxiv.org/pdf/1805.03454) shows the risk of patches that pass tests but are not correct in general. Expanding the scope requires a per-repository sandbox and much stricter data separation.
