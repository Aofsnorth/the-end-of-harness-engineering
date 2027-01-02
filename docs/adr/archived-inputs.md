# Recovering experiment records from a pinned revision

English · [Bahasa Indonesia](archived-inputs.id.md)

Decision 30 December 2026 WIB. One analysis reproduction requires 26 JSONL records and 26 SHA-256 companion files. All those inputs total 7,768,933 bytes. Revision [d7fef4e](https://github.com/Aofsnorth/the-end-of-harness-engineering/tree/d7fef4ee2d8a922180559a370428537602e2aaae12eea5f7307ca16d9e2bdf53/data) already contains those records. Referring to the full revision preserves the source trace even if the main branch changes.

## Reason and scope

The [Khan Lab data management guide](https://khanlab.bio/cbio7501-f26/pages/03-data-management.html) recommends explicit sources, checksum verification and read-only inputs. The [FAIR principles](https://doi.org/10.1038/sdata.2016.18) emphasize traceable data provenance and metadata that enables reuse. Therefore the [manifest](../../metadata/raw-sha256.json) stores the repository, revision, location, length and digest of each file. The [recovery script](../../scripts/fetch_data.py) checks the data without changing the grader or the scores.

| Directory | Logs | Contents |
|---|---:|---|
| `data/raw` | 19 | Pilot, learning, control, confirmation and transfer |
| `data/supplement` | 3 | Nanbeige experiments and the CLI comparison |
| `data/fresh` | 2 | V5 experiments |
| `data/v6` | 2 | V6 experiments |

Each log has one companion file. Input names refer to the locations expected by the frozen plan and experiment catalog. New outputs stay separate in `logs/`. No model weights are needed to recover the records.

## Steps and risks

1. Check the name list, log digests and checksum pairs. Reject redirected paths, hard links and changed old data, including when other parts of the input are still unavailable.
2. If all files already match, use those files directly. If any are missing, try `git archive` for the pinned revision from local objects. A shallow clone or a distribution without Git can fetch the same revision ZIP from HTTPS GitHub Codeload. No credentials are needed. The `--offline` option refuses downloads.
3. Check every required entry before writing any. Read only the names listed in the manifest. Do not extract the source tree or execute anything from the ZIP. Each new file is opened exclusively. After final verification, disable write permission on the inputs. The `--verify-only` option checks existing files without changing permissions.
4. If a checksum is wrong, stop the process. Investigate and keep the problematic copy in a separate location before requesting a new download. To undo a recovery, reuse the verified source package in a new directory. Do not overwrite the experiment trace.

SHA-256 checks consistency against the manifest. The authenticity of the evidence still depends on trust in the revision and the origin of the records. Old revisions remain in the Git history. Records available through GitHub can disappear if the repository is no longer available. Read-only bits help prevent accidental edits. The file owner can still change permissions. This limitation makes re-verification important every time the data is read.

## Proof

From the project root after the Pixi installation, run the following commands.

```sh
pixi run --locked python scripts/fetch_data.py
pixi run --locked python scripts/fetch_data.py --verify-only
pixi run --locked python -B -m unittest discover -s tests -p test_fetch_data.py
```

On Windows, two empty directories were used to check independent paths. An HTTPS download without Git and a local read from a clone with Git objects without checkout both produced 52 byte-for-byte identical files, without write permission. Offline reuse succeeded in both directories. The [automated test](../../tests/test_fetch_data.py) uses synthetic inputs to check rejection of corruption without model inference.
