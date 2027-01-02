# V8 on LFM3 and Nanbeige on a local GPU

English · [Bahasa Indonesia](V8-GPU.id.md)

This 2 January 2027 experiment measures how many tasks pass with V8 and how many tokens are used per solution. Two models are tested in turn on one NVIDIA GeForce RTX 4060 Laptop GPU. LFM3-1.7B uses BF16 and Nanbeige4.3-3B uses bitsandbytes NF4 with BF16 compute. All inference requests go to a local server at 127.0.0.1. The client names in the table indicate the sending software.

## Design

- The [GPU plan](../data/v8/gpu.json) uses the order, prompt, grader, strategies and per-task limits of the [V8 study](V8.md). The [GPU protocol SHA-256](../data/v8/gpu.sha256) binds the full plan, execution code and both profiles before inference. The run uses the working source at Git base `4d5c30f`. Local changes are recorded in the log header.
- Each model gets 63 slots in the same random order with seed 81173. Direct, Pi, Retry, V6, V7 Hybrid and V8 are each tested on eight tasks. DeepSeek Harness, MiniMax Code, OMP, OpenCode and Claude Code are each tested on `js-center`, `py-search` and `py-root`. The 11-configuration panel reuses 18 results from the main panel.
- The limit per slot is 180 seconds, four calls and 64 public checks. Before contacting the model, V8 can try 32 initial checks, while V6 and V7 Hybrid can try 16. The system reserves 4,096 tokens per call, including at most 96 output tokens. The GPU aggregate limit is chosen so that every slot can use its full budget, namely 252 calls or 1,032,192 tokens per model. This differs from the V8 pilot quota.
- The runtime verifies the SHA-256 of all model files, the device profile, template, greedy mode, token counts and test output. There are no tool calls by the model. The Python audit recomputes usage from receipts, then Node replays all decisions and grading. Token and time per solution include the cost of failures and one calibration per TEOHE strategy. Weight loading is not included in the measured time.

## Repeating the analysis without model weights

Use Windows x64, Git, PowerShell 7 and Pixi as in the [V8 guide](V8.md#setting-up-the-environment). Store the companion archive `TEOHE-V8-GPU-20270102.zip` in `reports/` or use the original files from `logs/`. The [manifest](../metadata/v8-gpu-sha256.json) records the size and SHA-256. The archive contains two logs with checksums, standalone HTML and result JSON.

```powershell
pixi install --locked
pixi run --locked v8-gpu-reproduce
```

Use `--archive JALUR_ZIP` for an archive in another location. The script checks the archive and copies only missing logs. A differing old file stops the process. This command does not run the model or clients. The Quarto report appears in `reports/v8-gpu-<hash>/hasil.html` together with `hasil.json`. The folder name depends on the content and tool version. The default report is in English; add `--lang id` for the Indonesian `reports/v8-gpu.id.qmd` template.

## Running new inference

This step can download again about 11.02 GiB of weights and model files in `.local/models/`. Prepare the device and client versions as in the [live guide](LIVE.md) and [V8](V8.md#setting-up-the-environment). Use an absolute path in `TEOHE_OMP_EXE` for OMP 19.9.0. In this measurement the verified binary is at `.local/dory/bin/omp-19.9.0.exe`, with the same SHA-256 as in the V8 pilot. Third-party binaries are provided separately.

```powershell
pixi run --locked npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
pixi run --locked v8-gpu
```

Use `--profile lfm3` or `--profile nanbeige` for a single profile. Each run uses a new ID. Use `pixi run --locked v8-gpu-audit ID` to audit one log and `pixi run --locked v8-gpu-report ID_LFM3 ID_NANBEIGE` to create the combined report.

## Limits of the conclusions

One measurement per task and strategy pair on eight already known tasks supports only descriptive conclusions. Prompt, initial search budget and delivery path change together. Some solutions are found without model calls. Tokenizer size, precision and computation cost differ between profiles. LFM3 uses the PyTorch reference implementation for causal convolution. Time depends on the device and system load. Token savings do not directly indicate electricity savings or monetary cost.
