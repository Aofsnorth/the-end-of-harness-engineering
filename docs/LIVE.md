# Local reproduction and inference

English · [Bahasa Indonesia](LIVE.id.md)

From the root of a clean clone, use Git and Pixi 0.87.0. Run `pixi install --locked`, then choose the command that matches your goal. The first installation requires network access. Prepare one working copy per process so that `npm ci` does not replace the dependencies of another process.

| Command | Work it runs | Evidence checked |
| --- | --- | --- |
| `pixi run reproduce` | Archive analysis and both Qwen experiments on CPU | Archive reports, CPU V6 and CPU V7 |
| `pixi run v7-smoke` | Run the [V7 pilot](V7.md) on CPU including validation and audit | `reports/v7.html` and `logs/v7-…-report/summary.json` |
| `pixi run v7-live --config data/v7/pilot.json` | V7 pilot on LFM3 then Nanbeige | One `logs/v7-…-report/v7.html` per model |
| `pixi run reproduce-offline` | Restore the [archive](adr/archived-inputs.md), replay evaluations and recompute numbers without inference | `reports/capstone.html` and `data/derived/summary.json` |
| `pixi run reproduce-cpu` | Run Qwen2.5-Coder-0.5B-Instruct locally on two V6 tasks | `logs/cpu-…-report/cpu.html`, `summary.json` in the same folder and a JSONL log matching the ID |
| `pixi run reproduce-full` | Archive analysis and repeat the V6 measurements on LFM3-1.7B and Nanbeige4.3-3B | `logs/<id>-report/replication.html`, `comparison.json` and two GPU logs |

**CPU demo.** Read the [profile, license and CPU requirements](../live/cpu/README.md). Pixi installs uv, then the launcher uses `live/cpu/uv.lock` for a separate environment. The weights, about 988 MB, are fetched once and verified on every use. The [schedule](../data/cpu-study.json) covers `js-center` and `py-search`, each with seven strategies. The program grades answers, replays logs and checks the number of calls, time and tokens. To check again without inference, replace `ID-CPU` with the full printed ID, including the `cpu-` prefix, in `pixi run --locked node scripts/cpu-study.mts ID-CPU audit`. The CPU results test the inference path. The main study uses two GPU models and eight tasks, including both demo tasks.

**GPU replication.** Use Windows x64 with an NVIDIA driver that supports CUDA 12.8 and `nvidia-smi`. The initial measurement used Windows 11 Pro 10.0.28000 and an RTX 4060 Laptop 8 GiB. Prepare space for two CUDA environments, package caches and weights of about 3.46 GB and 8.34 GB. Read the [LFM license](https://huggingface.co/LiquidAI/LFM3-1.7B/blob/f72dfe953f534820b0cbbbff63b003fd2d43ced5/LICENSE) and the [Nanbeige loading terms](adr/nanbeige.en.md) first. Two hash-pinned Nanbeige Python modules run with the user process's privileges.

```powershell
pixi run --locked reproduce-full --check-only
pixi run --locked reproduce-full --run-id ulang-v6-01
```

The first check lists prerequisites after archive analysis. Available file status does not yet prove that the weights can be loaded. The second command checks Pi, SoL-Pi, libraries and checkpoints, then runs 56 trials per model in sequence. Without `--run-id`, the program creates an ID from UTC time. Use a new ID every time. The `--skip-install` option requires the inference environment to already be available. The `--skip-fetch` option requires the checkpoints to already be available and still checks hashes.

Keep both logs `logs/ulang-v6-01-{lfm3,nanbeige}.jsonl` together with their respective `.sha256` files. Run `pixi run --locked reproduce-full --audit-run ulang-v6-01` to re-audit that pair without a GPU into `logs/ulang-v6-01-checked-report/`. The program refuses overwrites. Check that identities match and that pass and error pairs match. Exit code 0 can accompany a score difference. Code 2 in the comparison indicates an execution error and 3 indicates different identities. If replay stops or a checksum fails, keep the evidence and trace the cause before citing the results.

**Prompt audit without inference.** `pixi run --locked prompt-audit` checks the model, message order, tools and recorded cache reads. To recompute tokens with the original tokenizer after preparing the GPU environments, run the following two commands.

```powershell
.local/infer/Scripts/python.exe scripts/audit_prompts.py --tokenize lfm3
.local/nan-infer/Scripts/python.exe scripts/audit_prompts.py --tokenize nanbeige
```

The `instructionOnly` value measures the initial instruction. `systemTokens` covers Pi's additional metadata, counted separately from the conversation. `input` already covers the entire prompt after the template. Do not add the three together.

Sections 1 through 10 explain the manual steps on Windows for tracing or repeating a particular study. Skip the manual installation if the automatic launcher has already prepared a suitable environment.

## 1. Prepare data and software

Start from the project root. Check the [LFM Open License 1.0](https://huggingface.co/LiquidAI/LFM3-1.7B/blob/f72dfe953f534820b0cbbbff63b003fd2d43ced5/LICENSE) before fetching the weights.

```powershell
pixi install --locked
pixi run --locked reproduce-offline
pixi run --locked uv venv .local/infer --python 3.12.15
pixi run --locked uv pip install --python .local/infer/Scripts/python.exe -r live/requirements-win.txt --extra-index-url https://download.pytorch.org/whl/cu128 --index-strategy unsafe-best-match --only-binary :all:
.local/infer/Scripts/python.exe live/checkpoint.py
pixi run npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
git clone https://github.com/NVlabs/SoL-Pi.git .local/sol
git -C .local/sol checkout --detach 9f549646f846df9a8c51980eaf0a399c31bc58d2
```

Inference Python and analysis Python are two separate environments. The file `requirements-win.txt` pins the versions from the local installation. The `checkpoint.py` script does not fetch Python modules from the model card. It checks the SHA-256 of the configuration, template, license, tokenizer and weights. If a file already exists but is corrupt, keep a copy outside the revision directory then call the downloader again. Model loading re-verifies all files.

Use the SoL-Pi checkout without `node_modules`. Pi supplies the SDK when the extension is loaded. The alternative SDK test runs in a [separate directory](adr/sol-components.md). For the original Pi installer configuration, the standard path is still recognized. The following commands select the local Pi explicitly without changing the global Pi.

## 2. Running a model

After installation, the following short path loads a temporary server with an automatic loopback port, checks XML then closes the server after one study. Run the second command after the first command finishes, so that only one model is on the GPU. Use a new ID for each repetition.

```powershell
.local/infer/Scripts/python.exe -u live/session.py paired-01 2 retryPlain,shadowPlain,templatePlain stock,sheets,cycle
.local/infer/Scripts/python.exe -u live/batch.py gpu-01
pixi run node cli.mts audit logs/paired-01.jsonl
pixi run node cli.mts batch logs/gpu-01.jsonl
```

Read [revision control](adr/matched.md) and [static batch measurement](adr/batch.md). They produce different data. The reference archive names are `matched-lfm3` and `batch-lfm3`.

### Server for multiple studies

```powershell
.local/infer/Scripts/python.exe -u live/serve.py --port 31804
```

Wait for the JSON that lists `model`, `revision`, and `probe`. The process may open the port before it finishes reading the weights. The server only serves `127.0.0.1`, with `GET /v1/meta` and `POST /v1/infer`. The Node proxy translates Pi's chat format. The model produces XML text on the probe; no function is executed. Do not expose this port to the network. Stop the server with Ctrl+C when done.

## 3. Trial terminal

```powershell
$env:TEOHE_PI_JS=(Resolve-Path live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js).Path
$env:TEOHE_SOL_TS=(Resolve-Path .local/sol/src/sol-pi/index.ts).Path
pixi run node cli.mts doctor
pixi run smoke
pixi run integration
pixi run live demo-01 2 pi,sol,teohe,retry,edit stock 31804
pixi run node cli.mts audit logs/demo-01.jsonl
```

`smoke` and `integration` use synthetic replies. `live` requires metadata from an allowed local machine. Do not reuse the same result name. They all write to `logs/` and refuse overwrite. New times and text may differ. The legacy `pilot` path only accepts fixture identities and is not accepted by the study analysis.

The arguments after live are the name, the number of repetitions, the list of strategies, the list of tasks and the port. Here are examples of separate trials.

```powershell
pixi run live matrix-01 3 pi,sol,teohe,retry stock,sheets,cycle
pixi run live controls-01 1 pi,sol,teohe,sylph,council stock
pixi run live plain-01 1 pi,retryPlain,teohePlain,editPlain stock,sheets
pixi run live delegation-01 1 sol,planning,independent,targeted,rule stock,sheets,cycle
pixi run live awareness-01 1 aware,hidden stock,sheets,cycle
pixi run live search-01 1 sol,metaHarness,pareto stock
pixi run node cli.mts quix live demo-port
```

The strategy list is in `src/strategies.mts`. The Plain suffix removes extensions in a separate experiment. The main mode is text interaction with a fixed model. The spelling `sol` means one feature from the pinned version. There is no production profiling, second backend or frontier service. See [learning](learning.md) for B3, B4, RL and team selection.

## 4. Tracing

Every archive records machine identity, order, code checksum, budget, the prompt received, model responses, cost and decisions. Only relative file names may enter the catalog. After reviewing the entire log, add one complete experiment that is safe using the following command on the appropriate research copy.

```powershell
pixi run node scripts/archive.mts demo-01 pilot "Demo stok" "Pengembangan terpisah dari hasil utama."
pixi run --locked reproduce-offline
```

That command adds data to the local catalog. Do not run it if you only want to view demo scores. Catalog types include `pilot`, `quix`, `learn`, `batch`, one main `confirmation` and two main `transfer` archives. Analysis does not update archives. New experiments that fail must not be discarded based on their results. Do not include raw logs outside the catalog, personal machine profiles, credentials or weights in Git.

## 5. Repeating the TEOHE comparison with Pi

Use the complete source and follow the first section's installation for inference. The development test uses three old tasks. The confirmation test uses a fixed schedule from `data/confirmation-plan.json`. Run in sequence in the main directory so that the model is not loaded twice.

```powershell
.local/infer/Scripts/python.exe -u live/session.py dev-v2-01 1 pi,retry4Plain,teohe2Plain stock,sheets,cycle
.local/infer/Scripts/python.exe -u live/session.py dev-v3-01 1 pi,retry4Plain,teohe3Plain stock,sheets,cycle
.local/infer/Scripts/python.exe -u live/session.py --confirm replikasi-01
pixi run node cli.mts confirm audit logs/replikasi-01.jsonl
```

To check the original record without inference, use `pixi run node cli.mts confirm audit data/raw/confirm-lfm3.jsonl`. This process checks the order and all turns, then repeats the private grading. Timing equality can only be checked as part of the record.

The `confirm freeze` command is used once when drafting the protocol. It refuses to overwrite an existing plan. Replication uses that plan directly. If this set is used to improve the method, prepare another family for the next confirmation. Keep all replications separate so that the main results remain auditable.

## 6. Running TEOHE v4 and Retry on two models

To read the scores without a GPU, use these two audit commands after `pixi run --locked reproduce-offline`.

```powershell
pixi run node cli.mts transfer audit data/raw/transfer-lfm3.jsonl
pixi run node cli.mts transfer audit data/raw/transfer-qwen-coder.jsonl
```

Reproduction includes a [second check](../scripts/audit_transfer.py) in Python. It reads the 96 trials from JSONL again and matches CSV rows, token usage, the number of public checks, score differences and exact p-values against the TypeScript analysis output. Run `pixi run python scripts/audit_transfer.py` to check the existing tables without overwriting them. That check does not produce new responses.

To generate new answers, follow the installation in section 1. Also prepare space for the [Qwen Coder](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct) weights and check their license. The SoL checkout is needed for version identification in the manifest. The transfer path runs Pi without extensions. Use a new ID and wait until each process finishes. Check the exit status of every command. Code 2 from a completed study can indicate a service failure in the data.

```powershell
.local/infer/Scripts/python.exe live/fetch_profile.py data/profiles/lfm3.json
.local/infer/Scripts/python.exe live/fetch_profile.py data/profiles/qwen-coder.json
.local/infer/Scripts/python.exe -u live/transfer.py lfm3 replikasi-lfm3-01
.local/infer/Scripts/python.exe -u live/transfer.py qwen-coder replikasi-qwen-01
pixi run node cli.mts transfer audit logs/replikasi-lfm3-01.jsonl
pixi run node cli.mts transfer audit logs/replikasi-qwen-01.jsonl
```

Downloaded files must match the profile. If a download is interrupted, check and move the `.partial` files out of the revision directory before retrying. The downloader refuses to overwrite temporary files. The model is loaded from `.local/models/<revision>/`. Do not rerun `transfer freeze`. The schedule of 48 trials per model is already fixed in the [plan](../data/transfer-plan.json).

For another model, use a new key such as `uji-01` and create `data/profiles/uji-01.json` following the [adapter contract](adr/portable.md). List the trusted repository identity, the same model and tokenizer revision, and the SHA-256 of every file. Run the downloader and `live/transfer.py` with that key. Additional measurements are exploratory. Keep both main profiles and the reference catalog.

## 7. Testing Nanbeige4.3-3B against Pi and Retry

To read the original results without a GPU, run `pixi run --locked reproduce-offline` then use the following commands as needed.

```powershell
pixi run node cli.mts one-shot audit data/supplement/nanbeige-pi.jsonl
pixi run node cli.mts transfer audit data/supplement/nanbeige.jsonl
pixi run node cli.mts explain-transfer data/supplement/nanbeige.jsonl matrix
```

For new inference, prepare Pixi, local npm for Pi and the SoL checkout as in section 1. Steps that install the LFM3 environment and download its weights can be skipped if you are only testing Nanbeige. Study the [loading decision and security consequences](adr/nanbeige.en.md) and the [publisher model](https://huggingface.co/Nanbeige/Nanbeige4.3-3B). Prepare space for the second environment, package cache and weights of 8.34 GB. The following scripts use Python 3.12.15 in a separate environment.

```powershell
pixi run --locked uv venv .local/nan-infer --python 3.12.15
pixi run --locked uv pip install --python .local/nan-infer/Scripts/python.exe -r live/requirements-nanbeige-win.txt --only-binary :all: --extra-index-url https://download.pytorch.org/whl/cu128 --index-strategy unsafe-best-match
pixi run --locked uv pip check --python .local/nan-infer/Scripts/python.exe
.local/nan-infer/Scripts/python.exe live/nanbeige_checkpoint.py --fetch
.local/nan-infer/Scripts/python.exe -u live/nanbeige.py replikasi-nan-01
pixi run node cli.mts one-shot audit logs/replikasi-nan-01-pi.jsonl
pixi run node cli.mts transfer audit logs/replikasi-nan-01.jsonl
pixi run node --input-type=module -e "import {supplementalStudy} from './src/supplement/compare.mts'; import {supplementReport} from './src/supplement/report.mts'; console.log(supplementReport(await supplementalStudy('logs/replikasi-nan-01')).text)"
```

The initial check computes hashes of local files, so the GPU may appear idle for several minutes. The downloader only fetches files at the revision and hashes listed in the profile. If a download is interrupted, check the `.partial` files then move them out of the revision directory before retrying. Two official Python modules are kept in the local weight directory and run with the user process's privileges. Do not replace the profile contents with code from untrusted sources.

Use a new ID every time you repeat. The `live/nanbeige.py` command launches a loopback server then runs both blocks in sequence. Exit code 2 marks a trial error that is still recorded. Check the log if the process fails before both checksums are written. An OK status in the console means the trial ran without infrastructure errors. Task pass is determined by `result.pass`. Additional replications stay in `logs/`.

## 8. Comparing eight CLI configurations

**Archive replay.** From a source copy after reproduction, run `pixi run node cli.mts harness audit data/supplement/cli-nanbeige.jsonl`. The program re-checks the schedule, versions, graders and all decisions then recomputes the comparison from the logs. No external CLI installation is needed for replay.

**New inference.** Prepare Nanbeige and Pi as in section 7. Use Windows x64. Besides Pi, this measurement uses Claude Code 2.1.358, OpenCode 2.7.0, MiniMax Code 0.8.5 and DeepSeek Harness 0.4.0-rc.2. Make sure the first two executables are available with matching versions. If their locations differ, set the absolute paths in the `TEOHE_CLAUDE_EXE` and `TEOHE_OPENCODE_EXE` environment variables for that PowerShell session only. The SHA-256 recorded during testing is `3aa9da6362ba934b2fd096415918aab8281aa8c9d0fd03341477de9fbfaf5454` for claude.exe and `c5b30f63511b44e04f3d1c4a5474ee03133e2549047032f932d9e7cb4f121522` for opencode.exe. Check the files before running them. The binary distributions of both CLIs are not included in the task package.

Install the other two CLIs into a private folder from the included lock. Choose a clean project directory that has no DSH installation yet. The MiniMax installer checks the [better-sqlite3](https://github.com/WiseLibs/better-sqlite3/releases/tag/v12.11.1) module before using it.

```powershell
pixi run --locked python scripts/setup-minimax.py
pixi run --locked python scripts/setup-minimax.py --verify
$dsh = '.local/harness-deepseek'
New-Item -ItemType Directory -Path $dsh -ErrorAction Stop
Copy-Item -LiteralPath live/deepseek/package.json,live/deepseek/package-lock.json -Destination $dsh
pixi run --locked npm ci --prefix .local/harness-deepseek --ignore-scripts --include=optional --no-fund --no-audit
pixi run --locked node scripts/check-client.mts claude opencode minimax deepseek
```

The last command only tests the protocol with synthetic responses. All CLIs are directed to the loopback address and a temporary directory, without user service credentials. The measurement uses isolated configurations. [Technical decisions and limits](adr/harness.en.md) explain how each CLI's additional instructions are handled. Time spent downloading or loading the model is excluded from the trial time.

Run the server in the first terminal from the project root. The session name must be new. The server creates a port file after weight verification, loading and an initial test.

```powershell
.local/nan-infer/Scripts/python.exe -u live/harness_server.py uji-server-01
```

In the second terminal from the project root, wait for the port number to appear in the first terminal, then run the following commands. Change the ID for each replication. Do not overwrite the experiment plan.

```powershell
$portNumber = Get-Content -LiteralPath .local/uji-server-01/port -ErrorAction Stop
try {
    pixi run --locked node cli.mts harness live replikasi-cli-01 $portNumber
    pixi run --locked node cli.mts harness audit logs/replikasi-cli-01.jsonl
} finally {
    New-Item -ItemType File -Path .local/uji-server-01/stop
}
```

The live test requires executables and packages matching the versions in the plan. All 96 trials are shuffled together. If a CLI asks to continue after the token limit, the second request is refused. If a CLI fails to return text, the first measured response is stored in `unreturned` for cost calculation. Repeat the archive analysis with `pixi run python scripts/audit_harness.py`. That command matches the original CSV and JSON against the logs, separately from the replication logs.

## 9. Local repair before inference on 12 new tasks

**Analysis without a GPU.** After `pixi install --locked` and `pixi run --locked reproduce-offline`, use one of the following commands. Audit output lists all result pairs, including tasks that pass the public tests but fail the final grading. The explain command checks checksums and replays the entire log before displaying one task.

```powershell
pixi run --locked node cli.mts fresh audit data/fresh/lfm3.jsonl
pixi run --locked node cli.mts fresh audit data/fresh/nanbeige.jsonl
pixi run --locked node cli.mts explain-fresh data/fresh/nanbeige.jsonl seat
pixi run --locked python scripts/audit_fresh.py
```

Other task names are available in the [plan](../data/fresh-plan.json). Use the same task name to compare the decision paths of the two models. The demo numbers use the original records. Tests with synthetic responses only check the software contract.

**Re-measurement with a GPU.** Follow section 1 to prepare Pi and the SoL checkout. Prepare the LFM3 environment and LFM3 profile file as in section 6. Then prepare the Nanbeige environment together with checkpoint verification as in section 7. No Qwen or four external CLIs are needed. Use a new name for each replication. Wait for the first process to finish before the next so that only one model is active. Run from the project root.

```powershell
.local/infer/Scripts/python.exe -u live/fresh.py lfm3 ulang-v5-lfm3-01
pixi run --locked node cli.mts fresh audit logs/ulang-v5-lfm3-01.jsonl
.local/nan-infer/Scripts/python.exe -u live/fresh.py nanbeige ulang-v5-nanbeige-01
pixi run --locked node cli.mts fresh audit logs/ulang-v5-nanbeige-01.jsonl
```

The weights are verified before loading. After a local probe, the script checks the frozen plan and runs 72 combinations per model. OK lines only state that execution ran without errors. If there is a service failure, the process completing the schedule still writes all rows, audits and returns code 2. If there is no checksum, do not report a partial archive as a complete result. Keep failed trial files. There is no need to run `fresh freeze` on a package that already contains the plan.

Replications stay in `logs/`. Creating the first reference archive uses `pixi run --locked node scripts/archive-fresh.mts fresh-v5-lfm3-01 fresh-v5-nanbeige-01` after both measurements are complete. That command refuses to overwrite data already published in the local package. The [main protocol](adr/fresh.en.md) sets out paired comparison. [Additional charts](adr/fresh-budget.en.md) filter time and tokens of final answers without producing new answers.

## 10. V6 on Phaser and QuixBugs snippets

**Offline reproduction.** From a clean copy, install the environment with `pixi install --locked` then run `pixi run --locked reproduce-offline`. Downloads are needed if the required packages or archives are not available locally. This pipeline checks the source lock, replays decisions and grading, tests functions separately, builds reports and slides, then recomputes costs and result pairs in Python. Log reproduction does not re-estimate GPU time. The specific steps after installation and reproduction can be run as follows.

```powershell
pixi run --locked node cli.mts v6 audit data/v6/lfm3.jsonl
pixi run --locked node cli.mts v6 audit data/v6/nanbeige.jsonl
pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-search
pixi run --locked node cli.mts explain-v6 data/v6/nanbeige.jsonl js-center
pixi run --locked python scripts/audit_v6.py
```

Use another ID from the [plan](../data/v6/plan.json) to check failures. Each log line is one task and strategy pair after the metadata line. Check `events` to see the request, answers, public tests, cache and final decision. `result` separates development pass, final grading, time and model usage. The two `v6-*` entries in `data/derived/summary.json` store the [function check](adr/v6-integration.en.md) results in `integration.results`. Checksums detect changes to the archive, without guaranteeing the identity of the log author.

**New inference.** Prepare local Pi and SoL as in section 1, LFM3 as in section 6, Nanbeige as in section 7. Turn off other GPU work and avoid reinstalling dependencies during measurement. Use one new name per trial in the repo root. Run one block to completion before starting the next block.

```powershell
.local/infer/Scripts/python.exe -u live/v6.py lfm3 ulang-v6-lfm3-01
pixi run --locked node cli.mts v6 audit logs/ulang-v6-lfm3-01.jsonl
.local/nan-infer/Scripts/python.exe -u live/v6.py nanbeige ulang-v6-nanbeige-01
pixi run --locked node cli.mts v6 audit logs/ulang-v6-nanbeige-01.jsonl
```

One block contains 56 trials. OK messages state that there are no execution errors. See `pass` for pass status. Exit code 2 records one or more trial errors after replay. Keep all trials, including failed ones. An archive without checksums is not complete. The first archive is created with `pixi run --locked node scripts/archive-v6.mts v6-lfm3-01 v6-nanbeige-01`. This command refuses overwrites, profiles outside the plan and differing checksums. Do not re-freeze the plan or archive replications as reference.

**Additional models.** A local Transformers profile compatible with the [adapter](adr/portable.md) and the limits in section 6 can be tested separately. For example, after preparing the Qwen checkpoint and environment, run `.local/infer/Scripts/python.exe -u live/v6.py qwen-coder ekstensi-qwen-01` then `pixi run --locked node cli.mts v6 audit logs/ekstensi-qwen-01.jsonl`. The `extension` label keeps these results from mixing with the two main profiles. Other models require a profile that records the version, template, hashes, tokenizer and inference rules. Weight formats, remote APIs and tool use that are not yet supported require a new adapter and validation.
