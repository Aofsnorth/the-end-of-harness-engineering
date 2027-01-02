# Dory2.0 4B in eleven TEOHE configurations

English · [Bahasa Indonesia](DORY.id.md)

This study tests whether the number of internal model block loops changes the number of solutions, answer length and time per solution on short TEOHE tasks. The model used is NVIDIA-Nemotron-Labs Dory2.0 4B NVFP4 via local llama.cpp. All inference runs on the local machine without paid API requests. This study is optional and separate from `pixi run reproduce`.

Dory2.0 discusses repeating one model block up to several times for each token. **k** denotes that internal loop count; retry sends a new request from outside the model. Its design and limits follow the [Dory2.0 paper](https://arxiv.org/abs/2612.47240v1), while the tasks, controller, clients and grader follow the V8 matrix. The Quarto report is stored as `reports/dory-<hash>/hasil.html`.

## Rebuilding the HTML without a GPU

The evidence source is four CUDA inference logs from 2 January 2027. The [SHA-256 manifest](../metadata/dory-sha256.json) records the ID, size and checksum. The archive `TEOHE-Dory2-20270102.zip` contains four JSONL files and four checksums. The archive does not include server logs, weights or credentials. The code follows MIT. Rights to text, model outputs and data remain under the terms of their respective sources.

In a fresh copy, place the companion archive in `reports/`. If the original logs are already in `logs/`, the archive is not needed. With Git and Pixi 0.87.0, run from the project root.

```sh
pixi install --locked
pixi run --locked dory-reproduce
```

For an archive in another location, add `--archive JALUR_ZIP`. The script verifies the contents before restoring missing files as read-only. An old file with a different checksum stops the process. Node repeats grading and Python recomputes the results, then Quarto renders `reports/dory-<hash>/hasil.html` and `hasil.json`. The directory name follows the contents and tool version. The default report is in English; add `--lang id` for the Indonesian `reports/dory.id.qmd` template. Check four blocks, 252 slots, 257 calls, zero errors and 51 paired comparisons. A clean copy for replay needs only Pixi and this evidence after dependencies are installed.

All four logs record local changes on base revision `01af84a` during inference. The protocol records the source hash used. Testing from a clean clone checks replay. Repeating new inference and replication by a peer are separate checks.

## Design decisions

1. **Four k values.** Each run sets `dory2.num_loops` to 1, 2, 3 or 4 via a server argument. The same k value applies to all 63 slots in that run. The effective model has `28 + 24*k` layers; this number is checked from the model loading log, not only from the GGUF metadata. The KV cache uses `per_loop` mode.
2. **Same matrix as V8.** Six core strategies (`direct`, `pi`, `retry4`, `teohe6`, `v7Hybrid`, `teohe8`) run eight tasks. Five CLI clients (`deepseek`, `minimax`, `omp`, `opencode`, `claude`) run three shared tasks. The total is 63 slots per k: 48 core slots and 15 CLI slots. The three-task panel reuses the same task observations, not 11 new tasks.
3. **Per-slot and per-run limits.** Each slot has a limit of 180 seconds and at most four model calls. Each call uses a 4,096-token context, at most 96 output tokens, temperature 0, `reasoning off`, `cache_prompt=false`, and greedy decoding. One run of k is limited to 252 calls and 1,032,192 input-output tokens. These limits are set before inference.
4. **Runtime verification.** `data/dory/study.json` embeds the Hugging Face repository, revision, file names, sizes and SHA-256 of the weights, as well as the commit and SHA-256 of the llama.cpp archive. The runner checks the weight sizes and hashes, checks the build manifest against the binary hash, then matches the metadata overrides, effective layer count and GPU offload in the server log. The CUDA path must offload all layers; the CPU path must have zero GPU layers.
5. **Paired comparison.** Each task and configuration has one observation per k. The comparison is made on the same task, not on shuffled position. The report baseline is the smallest complete k; gained and lost count changes in pass status. Only complete runs with the same protocol, client versions, Pi, device, llama.cpp source, binary and weights are compared.
6. **Order and cost.** The execution order of k follows the protocol list `2, 1, 4, 3`; the report sorts results by k. Time covers model calls, client processes, local checks and failed attempts. Measurements do not include downloads, model loading, electricity or rates. The calibration cost of V6, V7 Hybrid and V8 is charged once per strategy in each run.

## Preparing new inference

Use a Windows x64 checkout, Git, Pixi 0.87.0, Visual Studio 2022 Build Tools (MSVC x64), CMake, Ninja, Python and Node as pinned in `pixi.lock`. The CUDA path requires CUDA Toolkit 12.8 and an NVIDIA GPU. The reported measurements use CUDA 12.8.93, MSVC 19.44 and an RTX 4060 Laptop 8 GB.

Prepare the project and client dependencies as in the [V8 guide](V8.md). Provide an OMP 19.9.0 binary matching the SHA-256 in that guide, then point `TEOHE_OMP_EXE` to that file. The path below is an example. The OMP 19.9.1 installed on the machine does not meet the protocol version.

```powershell
pixi install --locked
pixi run --locked inputs
pixi run --locked deps
pixi run --locked npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
$env:TEOHE_OMP_EXE = (Resolve-Path '.local/dory/bin/omp-19.9.0.exe').Path
```

The following command downloads and verifies the GGUF weights at the locked revision.

```powershell
pixi run --locked python scripts/run_dory.py --fetch-only
```

The llama.cpp binary is built from the source archive whose hash is checked by `scripts/build_dory.py`. On the test machine, the archive is verified against `sourceZip` then extracted; CMake uses Ninja, `GGML_CUDA=ON`, the `89-real` architecture for the RTX 4060, and the NVML header from NVIDIA/go-nvml at `.local/dory/cuda/include/nvml.h`. Without that header the CUDA backend compilation fails. The build output is installed at `.local/dory/gpu/bin/llama-server.exe` together with `build.json` containing the source commit, archive hash and binary hash. The CPU path is built the same way in `.local/dory/cpu/bin/`. No binaries or weights are stored in Git.

```powershell
pixi run --locked dory-build
pixi run --locked dory-build --cuda
```

## Checking the locked protocol

The digest is already in `data/dory/study.sha256`. Check that value without replacing it. The digest covers the configuration, study runner, compilation script, V8 source and harness plan. Python audit and reporting are outside this digest.

```powershell
pixi run --locked node scripts/dory.mts check
```

This study uses digest `ad7ee665c94cae0ff3cadb589da82f04af149e2dba59467e44cbd66df4034d7c`. Changing a hashed file after the freeze makes the next check fail with `changed-dory-protocol`; old logs still keep the original digest.

## Running the study

Run all k values in one process so the report can compare the four runs. For each k the runner starts llama-server on loopback, waits for the model to be ready, checks the overrides and layer count, then runs the 63 slots through `scripts/dory.mts live`. The server log is stored in `logs/dory-<id>-server.log`; the trial log and checksum are written to `logs/dory-<id>.jsonl` and `.sha256`.

```powershell
pixi run --locked dory-live --cuda
```

The CPU path is available by omitting `--cuda`, but initial measurements show that a 130-token prompt takes about 10–13 seconds (10–15 tokens/second). The OMP slot sends a system prompt of about 3,100 tokens, so the CPU path is expected to exceed the 178.5-second limit per slot and is not suitable for this full study. The CUDA run uses full offload and was verified separately before the study.

## Audit and reports

Each run is audited immediately after it finishes. The audit checks the log checksum, header, arguments and runtime depth, call/token limits, recomputes the summary, then replays all decisions through Node without new inference. Exit code 2 marks recorded operational errors or no calls; such runs are kept in the report as excluded.

```powershell
pixi run --locked python scripts/audit_dory.py <id>
pixi run --locked python scripts/report_dory.py <id-k1> <id-k2> <id-k3> <id-k4>
pixi run --locked node scripts/dory.mts replay <id>
```

Reporting creates `reports/dory-<hash>/hasil.html` and `hasil.json` from `reports/dory.qmd`. This process does not run the model again. To compare all k values, provide one complete run per k with the same protocol and runtime; runs containing errors are still shown as evidence, but do not enter the comparison.

## Results

The study was run on 2 January 2027 with CUDA 12.8 on an RTX 4060 Laptop 8 GB. All four runs completed 63 slots per k value without operational errors, truncated answers or reported cached tokens. The Quarto report is stored in `reports/dory-d474928576a0/hasil.html` together with `hasil.json`. The figures below are recomputed from logs that pass audit and Node replay.

| k | Run ID | Effective layers | Passed (63 slots) | Six core (48) | Five CLI (15) | Calls | Tokens | Measured seconds |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | `dory-dad7d6a3-d835-466f-b5f5-3e83ee3644ea` | 52 | 30/63 | 22/48 | 8/15 | 84 | 29,409 | 122.625 |
| 2 | `dory-e61c0489-2767-42b7-91bc-85ab518bc1c0` | 76 | 61/63 | 46/48 | 15/15 | 56 | 22,901 | 109.684 |
| 3 | `dory-283d341e-57cc-4e03-b1e8-f48c3cf93a18` | 100 | 61/63 | 46/48 | 15/15 | 56 | 22,883 | 114.565 |
| 4 | `dory-7677290f-914a-4312-8748-bf6011c6f008` | 124 | 58/63 | 44/48 | 14/15 | 61 | 24,109 | 139.238 |

Measured seconds is the sum of the time of all 63 unique slots plus one actual calibration (366, 415, 337 and 343 ms), without model loading time and downloads. In each block there are 10 solutions without model calls, namely 3 from V6, 3 from V7 Hybrid and 4 from V8. At k = 2 and 3, 51 of 53 slots that use the model pass. Two failures occur on `py-pack` in the direct control and Pi. At k = 4, Pi, Retry and Claude Code also fail on `py-root`.

The server reports an offload of `53/53` layers to the GPU for all k. The effective layer counts are 52, 76, 100 and 124, matching `28 + 24*k`.

| Configuration | Tasks | k = 1 | k = 2 | k = 3 | k = 4 |
|---|---:|---:|---:|---:|---:|
| Direct | 8 | 1 | 7 | 7 | 7 |
| Pi | 8 | 1 | 7 | 7 | 6 |
| Retry | 8 | 1 | 8 | 8 | 7 |
| V6 | 8 | 6 | 8 | 8 | 8 |
| V7 Hybrid | 8 | 6 | 8 | 8 | 8 |
| V8 | 8 | 7 | 8 | 8 | 8 |
| DeepSeek Harness | 3 | 1 | 3 | 3 | 3 |
| MiniMax Code | 3 | 2 | 3 | 3 | 3 |
| OMP | 3 | 2 | 3 | 3 | 3 |
| OpenCode | 3 | 2 | 3 | 3 | 3 |
| Claude Code | 3 | 1 | 3 | 3 | 2 |

**All configurations gain additional solutions relative to k = 1.** The paired report chooses the smallest complete k, k = 1, as the baseline. Therefore the paired table does not show regressions from k = 2 or 3 to k = 4: Pi drops from 7/8 to 6/8, Retry from 8/8 to 7/8 and Claude Code from 3/3 to 2/3. The total number of passes at k = 2 and k = 3 is the same, 61/63; k = 4 drops to 58/63. V6, V7 Hybrid and V8 remain 8/8 at k = 2 to 4.

**Direct answers are shorter after k = 1.** For the direct control, input stays at 1,139 tokens, while output drops from 95 tokens at k = 1 to 73, 67 and 67 tokens at k = 2, 3 and 4. Output per call drops from 11.875 to 9.125, 8.375 and 8.375. Passes rise from 1/8 to 7/8. On the three shared-task panel, output length changes are not uniform: MiniMax, OMP and OpenCode each rise by 4.8%, 10.0% and 4.8% from k = 1 to k = 2, then stay flat. The total tokens for those three clients are relatively flat because the system input dominates.

**The lowest time is recorded at k = 2.** The time of all slots drops from 122.625 seconds at k = 1 to 109.684 seconds at k = 2, then rises to 114.565 and 139.238 seconds. Part of the k = 1 cost comes from 84 calls, including 29 Retry calls, compared with 56 calls at k = 2 and 3. Time per passing answer is also affected by the number of passes; on the direct control, time per pass drops from 3.763 to 0.748, 0.827 and 1.045 seconds. The execution order follows protocol `2, 1, 4, 3`, with only one measurement per k and uncontrolled background load, so small time differences cannot yet be separated from noise or order.

**Cost calculation example.** The direct control at k = 2 uses 1,139 input tokens and 73 output tokens, 1,212 tokens total for eight tasks. Divided by seven passing solutions, this gives 173.143 tokens and 0.748 seconds per solution. At k = 4, 1,206 tokens divided by seven solutions gives 172.286 tokens, but the time is 1.045 seconds per solution. The model is loaded again outside the measurement for each k.

To select the four original IDs explicitly, use the following command after restoring the logs.

```powershell
pixi run --locked python scripts/report_dory.py dory-dad7d6a3-d835-466f-b5f5-3e83ee3644ea dory-e61c0489-2767-42b7-91bc-85ab518bc1c0 dory-283d341e-57cc-4e03-b1e8-f48c3cf93a18 dory-7677290f-914a-4312-8748-bf6011c6f008
```

## Limits of the conclusions

- The eight core tasks and three shared tasks are a small sample and were already used in V6/V8. One observation per task-k pair does not add independent tasks as k increases.
- The paper reports geometric means across 13 benchmarks with temperature 1 and a 262,144-token context. This pilot uses short tasks, greedy decoding, a 4,096 context and a 96-output-token limit; long answers can be truncated.
- Differences between strategies can reflect several changes at once, for example the number of local checks, instructions and transport path. CLI clients only send text without built-in tools; client names indicate the software that accesses the same model.
- Time can be affected by machine load and execution order. There is no claim about rupiah cost savings, electricity or the performance of other models.
- For capstone assessment, automatic evidence consistency does not yet replace testing from a clean copy and a peer replication report as required by the Khan Lab rubric.
