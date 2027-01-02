# The End Of Harness Engineering

English · [Bahasa Indonesia](README.id.md)

**TEOHE 0.2.0 · Quality, cost and time comparison on local models**

Can an agent repair its own way of working at a reasonable cost? This project compares single-worker answers, retry effort, policy changes and role division. The final assessment takes place separately from the model.

**V7 experimental edition.** The standard command produces the [V7 pilot](docs/V7.md) from new Qwen inference on CPU. Compare V7 with V6 per task, including the cost of selecting a policy. V7 is still at the research stage. Use a revision that includes `data/v7/smoke.plan.json`. While this branch is not yet published, use the V7 source ZIP or a local clone of the tested branch.

**Optional V8 study.** The [V8 guide and results](docs/V8.md) compare six strategies on eight tasks and eleven strategies on three shared tasks. The guide separates CPU inference, paid APIs, log recomputation and interrupted runs. The standard reproduction command still runs V7 without an API key.

**Local Dory2.0 4B.** [Results and reproduction](docs/DORY.md) cover four model depths and eleven configurations. At k = 2 and 3, 61 of 63 slots pass, including 10 solutions without model calls. With the companion archive `reports/TEOHE-Dory2-20270102.zip` or the original logs, run `pixi run --locked dory-reproduce` to produce `reports/dory-<hash>/hasil.html` without a GPU. New inference via `pixi run --locked dory-live --cuda` requires runtime preparation and a local client. The [evidence manifest](metadata/dory-sha256.json) stores checksums. The standard project command still runs V7.

**V8 on GPU and V9.** [V8 GPU](docs/V8-GPU.md) tests LFM3 BF16 and Nanbeige NF4. [V9](docs/V9.md) keeps all V7 Hybrid and V8 solutions on eight comparable panels, including four direct Dory measurements. LFM3 rises from 5/8 in V8 to 8/8 in V9. V8 uses fewer tokens per solution on the other seven panels. Two `qd/mmodel_latest` measurements are presented separately because the gateway reports `auto`. Save `TEOHE-V9-Live-20270102.zip` in `reports/` then run `pixi run --locked v9-reproduce --live-archive` to render the HTML again without a GPU or API.

## How to reproduce the main results

1. **What is tested?** Does choosing the local check budget separately for each profile save time and tokens per solution? V7 tests six strategies on two tasks on CPU. The V6 archive contains seven strategies on eight tasks for LFM3 and Nanbeige.
2. **How does it relate to publication?** This is an unpublished capstone. See the [mapping of 13 V7 papers](docs/adr/v7-evidence.md), the [V6 protocol](docs/adr/v6.en.md) and the [research foundation](docs/RISET.md).
3. **What is in the repository?** `src/` holds the controller and evaluator, `data/` holds plans and tasks, `metadata/` records data origin, `scripts/` runs audits, `tests/` checks regressions. The Quarto sources are in `reports/capstone.qmd` and `reports/v7.qmd`.

**Report language.** All generated reports (V9, V8 GPU, V8, Dory, V7, capstone, CPU demo and full replication) use English as the default (`lang: en`). Add `--lang id` to the report or reproduction script for the Indonesian version. Indonesian templates are stored as `reports/*.id.qmd`, while the default `reports/*.qmd` templates are English. Documents in `docs/` use English by default with Indonesian copies as `docs/**/*.id.md`. Checksum-locked protocol records keep their original Indonesian file and have English translations as `docs/**/*.en.md`.
4. **What hardware and software are required?** Git, Pixi 0.87.0, Windows x64 or Linux x86_64 (glibc ≥ 2.28 for the CPU demo). The standard commands use CPU and download Qwen weights of about 1 GB, outside the package size. Prepare internet access for the first installation. No API key or global Pi is required. GPU replication requires Windows x64 and an NVIDIA GPU supporting the CUDA 12.8 runtime. See the [environment](docs/toolchain.md) and [inference](docs/LIVE.md).
5. **How to run it?** Clone the evaluated revision into an empty folder. The following Git commands apply once that revision is available on the main branch. Match the SHA with the collection revision. For the source ZIP, verify the checksum and start from the Pixi step inside the `TEOHE` folder.

```sh
git clone https://github.com/Aofsnorth/the-end-of-harness-engineering.git
cd the-end-of-harness-engineering
git rev-parse HEAD
pixi install --locked
pixi run reproduce
```

6. **What output is checked?** Open `reports/v7.html`. Make sure the ID matches the terminal and `reports/v7.json`. Check 6 preparation trials, 12 evaluations, real model calls, zero service errors and validation decisions. Scores and times may change. The separate V6 demo produces 14 new trials in `logs/cpu-…-report/cpu.html`. For the archive, match `reports/capstone.html` with `data/derived/v6.md`. V6 passes 7/8 LFM3 tasks and 8/8 Nanbeige tasks. See the [three-minute demonstration guide](docs/SIDANG.md) and [peer replication sheet](docs/REPRODUKSI-REKAN.md).
7. **How to cite and contact the authors?** Use the *Cite this repository* button or [CITATION.cff](CITATION.cff), include the Git hash and cite the original research separately. Report issues via [GitHub Issues](https://github.com/Aofsnorth/the-end-of-harness-engineering/issues) with the system version and sanitized error messages.

| Command | Work it runs | Main output |
|---|---|---|
| `pixi run reproduce` | Archive analysis, tests, audit, reports and two CPU experiments in sequence | Output of the next three commands |
| `pixi run v7-smoke` | V7 test with local Qwen, policy validation, replay and manipulation tests | `reports/v7.html`, `logs/v7-…-report/summary.json` |
| `pixi run reproduce-offline` | Verify hashes, replay traces and recompute statistics without loading a model | `reports/capstone.html`, `data/derived/` |
| `pixi run reproduce-cpu` | Download or verify Qwen2.5-Coder-0.5B-Instruct, run seven strategies on two tasks and audit the results | `logs/cpu-…-report/cpu.html` |
| `pixi run reproduce-full` | Archive analysis, prepare LFM3-1.7B and Nanbeige4.3-3B, run 112 new trials on GPU and compare with the archive | `logs/<id>-report/replication.html` and `comparison.json` |
| `pixi run v7-live --config data/v7/pilot.json` | Separate V7 pilot on both GPU models in turn | `logs/v7-…-report/v7.html` per model |

The CPU demo tests the inference path on different models and samples. To repeat the main measurements from the original weights, choose `reproduce-full`. After `pixi run inputs`, check GPU prerequisites with `pixi run --locked python scripts/reproduce_full.py --check-only`. New results are stored in `logs/`. The additional reports `reports/index.html` and `reports/slides.html` cover the study history.

### Data availability and license

`pixi run inputs` fetches 26 logs and 26 checksum files from a [fixed public revision](https://github.com/Aofsnorth/the-end-of-harness-engineering/tree/d7fef4e/data), verifies the [SHA-256 manifest](metadata/raw-sha256.json) and makes them read-only. The script prefers local Git objects and uses HTTPS if history is unavailable. `reproduce-offline` means without inference. On a new machine, packages and data that are not yet available still require network access. To work offline, prepare the Pixi and npm caches, then check the data with `pixi run --locked python scripts/fetch_data.py --offline`. [Archiving details](docs/adr/archived-inputs.md).

Code and software documentation follow [MIT](LICENSE). Phaser snippets include [MIT 2018](data/v6/js/license.txt) and [MIT 2020](data/v6/js/LICENSE.md), QuixBugs includes [MIT](data/v6/py/LICENSE). Research text and experiment logs do not yet have a separate open license. Public availability does not grant additional permission for redistribution. Model licenses and third-party materials remain with their sources. Weights, credentials and caches are not included.

## Versions, models and usage limits

**0.2.0** is the software version matched with `package.json`, `pixi.toml` and `CITATION.cff` when building the package. V4 through V7 mark strategies. The `v7` suffix on the ZIP marks the research edition, without changing the release number. Record the source revision with `git rev-parse HEAD`.

The policy does not select answers based on model name, task ID or answer table. It is designed specifically for one JavaScript arithmetic expression. Mutation operators, limits, examples and format rules are fixed. Profiles in the [v4 transfer path](docs/adr/portable.md) support adding compatible Transformers text models via [section 6](docs/LIVE.md). The official v5 measurement path is limited to two frozen profiles. Add a separate study to evaluate v5 with a new profile. Support for other weight formats, adapters or harness agents is not automatically available.

## V6 on Phaser and QuixBugs snippets

**V6 preserves all six V4 successes on each model.** On LFM3, V6 adds one solution while reducing time per solution by 61.4% and tokens per solution by 68.5%. On Nanbeige, V6 adds two solutions and reduces time per solution by 72.0% and tokens per solution by 72.1%. These are exploratory measurements on the same eight numeric tasks. One task changes the score by 12.5 percentage points.

| Strategy | LFM3 passed | Seconds/solution | Tokens/solution | Nanbeige passed | Seconds/solution | Tokens/solution |
|---|---:|---:|---:|---:|---:|---:|
| Pi | 0/8 | NA | NA | 1/8 | 37.96 | 1,881.0 |
| Retry | 1/8 | 227.17 | 9,975.0 | 1/8 | 126.83 | 7,670.0 |
| Retry + format | 3/8 | 67.44 | 3,063.7 | 4/8 | 27.77 | 1,360.8 |
| V4 | 6/8 | 37.15 | 1,531.8 | 6/8 | 17.98 | 907.2 |
| V5 | 4/8 | 47.88 | 2,028.8 | 4/8 | 25.52 | 1,304.0 |
| V6 local without model | 5/8 | 0.17 | 0 | 5/8 | 0.17 | 0 |
| **V6** | **7/8** | **14.35** | **482.4** | **8/8** | **5.03** | **252.8** |

Cost includes all failures and one calibration per V6 variant. NA means there is no solution. The [V6 strategy](src/v6/strategy.mts) searches for small changes in the initial code, then alternates between the worker draft and the initial code. Three tasks finish before the first request. On `py-lis`, local rules find the answer at candidate 17, so the initial budget of 16 still triggers a call that could actually be avoided. The proposed operator order was rejected in validation. The benefit of order learning has not been proven.

The 112 trials use two local models through Pi without tools. Seven strategies receive the same limits. Each task tests one JavaScript expression with the location given, including when the source is Python. [Additional checks](docs/adr/v6-integration.en.md) test the final answer inside the original function and give the same verdict. The exact McNemar test of V6 against V4 gives p = 1.00 and 0.50. This sample does not yet support general conclusions about other models, full repository tasks or external harnesses. Additional compatible Transformers profiles receive the `extension` label.

See the [prompt audit and replication](docs/adr/verified-reproduction.md), [protocol](docs/adr/v6.en.md), [catalog and hashes](data/v6/index.json), [failure analysis](docs/STATUS.md), [demonstration guide](docs/SIDANG.md) and [how to repeat inference](docs/LIVE.md). After reproduction, trace the two examples below.

```sh
pixi run --locked node cli.mts explain-v6 data/v6/nanbeige.jsonl py-lis
pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-root
```

## Early local repair on 12 new tasks

**TEOHE v5 matches Retry + format on all tasks in both models with lower time and tokens per success.** On LFM3, v4 still passes two additional tasks. The table summarizes local inference with Pi 1.12.0 without tools. All 144 trials and 327 calls completed without service errors. Model loading time is excluded.

| Model | Strategy | Passed | Calls | Seconds/solution | Tokens/solution |
|---|---|---:|---:|---:|---:|
| LFM3 BF16 | Pi | 0/12 | 12 | NA | NA |
| LFM3 BF16 | Retry | 1/12 | 47 | 274.62 | 15,069.0 |
| LFM3 BF16 | Retry + format | 4/12 | 40 | 59.89 | 3,198.5 |
| LFM3 BF16 | TEOHE v4 | 6/12 | 40 | 41.40 | 2,132.3 |
| LFM3 BF16 | TEOHE v5 | 4/12 | 34 | 50.99 | 2,688.8 |
| Nanbeige NF4 | Pi | 1/12 | 12 | 49.68 | 2,751.0 |
| Nanbeige NF4 | Retry | 1/12 | 45 | 211.38 | 12,107.0 |
| Nanbeige NF4 | Retry + format | 5/12 | 34 | 36.28 | 1,873.8 |
| Nanbeige NF4 | TEOHE v4 | 5/12 | 34 | 38.56 | 1,873.8 |
| Nanbeige NF4 | TEOHE v5 | 5/12 | 29 | 31.92 | 1,620.4 |

The no-model search control passes 1/12 in each block. NA means the ratio is undefined because there are zero successes. Time and tokens per success include all failed attempts. No billing or electricity measurements. V5 saves calls by checking the initial code before calling the model. In both blocks, one no-model decision is correct and one is wrong. The success-rate difference vs Pi has a two-sided exact p of 0.125 on both models. This sample does not yet prove general superiority.

Run `pixi run --locked node cli.mts explain-fresh data/fresh/lfm3.jsonl snap` to view one failure. The [protocol](docs/adr/fresh.en.md), [measurement steps](docs/LIVE.md), [milestone 11 recap](docs/STATUS.md) and [defense materials](docs/SIDANG.md) explain the evidence and its limits. The comparison of eight CLIs and strategies below uses the earlier task family. Compare methods on the same set.

## Results on eight configurations

**TEOHE v4 and Retry + format both solve 10/12 tasks.** All paths use local Nanbeige4.3-3B with NF4, without tools. CLI names indicate the software invoked. Provider models Claude, DeepSeek and MiniMax are not called.

| Configuration | Passed | Tokens/solution | Seconds/solution | CLI errors |
|---|---:|---:|---:|---:|
| Pi | 6/12 | 438.5 | 7.50 | 0 |
| Retry | 6/12 | 1282.2 | 22.59 | 0 |
| Retry + format | 10/12 | 482.3 | 9.00 | 0 |
| TEOHE v4 | 10/12 | 482.3 | 8.98 | 0 |
| Claude Code | 7/12 | 380.7 | 7.72 | 2 |
| OpenCode | 4/12 | 1742.5 | 23.63 | 2 |
| MiniMax Code | 5/12 | 2404.2 | 17.21 | 0 |
| DeepSeek Harness | 5/12 | 794.6 | 13.81 | 1 |

Pi and the four external CLIs get one call per task. The three Pi-based strategies can make up to four calls. All cost, including failed attempts, is divided by the number of passes. Model loading time is excluded. No rates or energy consumption are measured. All five errors occur at the 96-token limit. This is a text-mode test on short tasks. The ranking does not predict performance in full agent mode or frontier models.

Run `pixi run node cli.mts harness audit data/supplement/cli-nanbeige.jsonl` to audit that study. See the [protocol](docs/adr/harness.en.md), [format analysis](docs/adr/harness-format.md), [new measurements](docs/LIVE.md) and [interpretation](docs/STATUS.md). The report provides selectable time and token charts.

## Nanbeige4.3-3B with direct Pi measurement

In the two-block measurement using Nanbeige NF4, v4 passes 10/12, Pi 6/12 and Retry 6/12. Retry + format also passes 10/12. All additional passes come from formatting. V4 requires 9.12 seconds and 482.3 tokens per success, compared with Pi 8.05 seconds and 438.5 tokens and Retry 22.15 seconds and 1282.2 tokens. These results are specific to 12 JavaScript expression tasks. See the [design and full repetition notes](docs/adr/nanbeige.en.md).

## Transfer test results on two local models

**TEOHE v4 solves one more task than Retry on LFM3 and two more tasks on Qwen.** All methods run the same 12 JavaScript expression tasks in this study. Each final answer must pass three public examples and eight private cases.

| Method | LFM3-1.7B | Qwen2.5-Coder-0.5B-Instruct |
|---|---:|---:|
| Retry | 8/12 | 0/12 |
| Retry + format | 9/12 | 0/12 |
| TEOHE v4 | 9/12 | 2/12 |
| No-model search | 2/12 | 2/12 |

Retry requests one answer and up to three revisions based on public test results. V4 can also extract the first expression from text that fails formatting. If all attempts fail, the program tests small changes to the draft and initial code. Weights and strategy rules remain fixed during the experiment. V4 uses 172 public checks on LFM3 and 416 on Qwen. Retry uses 30 and 48. The maximum limits are the same; the actual work differs.

On LFM3, formatting alone matches v4. On Qwen, no-model search solves the same two tasks as v4. The difference against Retry still has a 95% bootstrap interval that includes zero. There is not yet a basis to conclude general superiority, benefits of automatic evolution or support for all models. Read the [detailed results](docs/STATUS.md), [adapter limits](docs/adr/portable.md) and [experiment design](docs/adr/transfer.en.md).

To show the origin of the additional successes during the defense, run the two examples below after reproduction.

```sh
pixi run node cli.mts explain-transfer data/raw/transfer-lfm3.jsonl overlap
pixi run node cli.mts explain-transfer data/raw/transfer-qwen-coder.jsonl matrix
```

## Earlier confirmation on 12 other tasks

**TEOHE v3 solves 2 tasks, Pi 1 task and conditional retry 4 tasks.** The difference against Pi comes from one task, `mirror`. TEOHE succeeds on the first revision, before the policy selector is used. On ten occasions the selector always sends choice 3. There are no additional successes after that step.

| Method | Passed | Calls | Total seconds | Seconds per success |
|---|---:|---:|---:|---:|
| Pi | 1/12 | 12 | 66.6 | 66.6 |
| Conditional retry | 4/12 | 43 | 260.4 | 65.1 |
| TEOHE v3 | 2/12 | 43 | 210.2 | 105.1 |

Pi here uses one call without tools. The LFM3-1.7B BF16 model and initial prompt are the same across all paths. TEOHE exceeds Pi in the number of tasks passed in the sample, with more time and tokens per success. One win, eleven ties and no losses do not yet prove general superiority. Ten ties occur because both methods fail.

After installation, run `pixi run node cli.mts compare data/raw/confirm-lfm3.jsonl` to repeat the check and display each pair. Read the [protocol](docs/adr/confirmation.en.md) and [task limitations](docs/adr/confirmation-tasks.md). v3 is a strategy name in release 0.2.0. The model weights remain the same.

## Pilot findings

Three development tasks are run three times per configuration on LiquidAI/LFM3-1.7B BF16. Pi and the retry control each succeed 3 of 9 times. Pi with ObservationPack and TEOHE each succeed 0 of 9 times. All nine TEOHE proposals fail the format contract. The repetitions come from the same three tasks. **There is not yet evidence that evolution beats retry.** Follow-up experiments, including valid policy code changes that were then reverted, are recorded separately. The first pilot's time was also affected by test dependency installation activity. See the [chronology and limits](docs/STATUS.md).

### December 30 follow-up test

In the [18 trials with matched revisions](docs/adr/matched.md), two strategies request the same policy proposal. When the instruction is used, the worker passes 2/6. When the instruction is withheld, the worker passes 4/6. Direct retry also passes 4/6 with fewer calls. The difference appears in two repetitions of one task. These results apply to three development tasks with Pi without extensions. [GPU batch measurements](docs/adr/batch.md) stand separately.

To audit one real trial without loading a model, run

```sh
pixi run node cli.mts audit data/raw/pilot-lfm3.jsonl
pixi run node cli.mts audit data/raw/bounded.jsonl
pixi run node cli.mts audit data/raw/matched-lfm3.jsonl
pixi run node cli.mts audit data/raw/guided-dev.jsonl
pixi run node cli.mts confirm audit data/raw/confirm-lfm3.jsonl
pixi run node cli.mts transfer audit data/raw/transfer-lfm3.jsonl
pixi run node cli.mts transfer audit data/raw/transfer-qwen-coder.jsonl
pixi run node cli.mts batch data/raw/batch-lfm3.jsonl
pixi run node cli.mts quix replay data/raw/quix-lfm3.jsonl
pixi run node cli.mts learn replay data/raw/router-lfm3.jsonl
```

In the `bounded` archive, find `policy.template.selection` in task `sheets`. The model chooses how to check the answer. The controller builds a function from that choice, tests both branches and asks the worker to try again. The answer still fails on a label count that does not divide evenly, so the change is rejected. This differs from merely requesting a second answer.

## How it works

```mermaid
flowchart TD
    A[CLI and manifest] --> B[Quota controller]
    B --> C[Strategy and worker]
    C --> D[Pi or Pi with ObservationPack]
    D --> E[Local LFM3]
    E --> F[JavaScript patch in QuickJS Wasm]
    F --> G[Development tests]
    G --> H[Propose change and retest]
    H --> I[Accept or restore parent]
    I --> J[Private evaluator]
    J --> K[Archive, replay and reports]
```

Only adaptive strategies pass through the change step. The worker receives the description and development feedback. Private tests, budget and score are not exposed as tools. The editable program is limited to controlled expressions. There is no shell access for model-proposed code.

| Location | Purpose |
|---|---|
| [Map of 13 papers](docs/RISET.md) and [decisions](docs/adr/) | Relation of methods to primary sources, comparison evidence and adoption limits |
| [Strategies](src/strategies.mts), [evolution](src/evolution/), [teams](src/teams/) | Definitions of baselines, cost and learning mechanisms |
| [Controller](src/controller.mts) and [evaluator](src/evaluator.mts) | Reservation, replay, public and private tests |
| [Adaptive strategies](src/adaptive.mts), [confirmation](src/confirmation/) and [locked plan](data/confirmation-plan.json) | Pi, conditional revision, TEOHE v3, cost and paired comparison |
| [Transfer](src/transfer/), [adapter](docs/adr/portable.md) and [v4 protocol](docs/adr/transfer.en.md) | Comparison with Retry, formatting and no-model search on two profiles |
| [Catalog](data/index.json), [raw data manifest](metadata/raw-sha256.json) | Selection of complete trials and checksums. New results in `logs/` are not automatically included |
| `data/derived/` | Summaries, main trial CSVs, Quarto materials and result hashes |
| [Learning](docs/learning.md) and [defense practice](docs/SIDANG.md) | B3, B4, C3 and questions to explain yourself |
| [AI assistance](docs/AI.md), [citation](CITATION.cff), [license](LICENSE) | Origin of contributions, citation and license limits |

## Validation

The `TEOHE-0.2.0-v7-submission.zip` package contains reproduction materials, analysis output, reports and presentation. After extraction, open `TEOHE/reports/v7.html` and `TEOHE/reports/capstone.html`. The `TEOHE-0.2.0-v7-source.zip` package contains only reproduction materials. Both exclude weights and new logs. See [how to build and verify packages](docs/V7.md#package).

`pixi run check` runs strict type checks, formatting, lint and tests. `pixi run demo` is a simulation. `pixi run smoke` and `pixi run integration` require Pi and extensions, but use synthetic HTTP. See the [test of four SoL-Pi mechanisms](docs/adr/sol-components.md) and [unofficial QuixBugs port](docs/adr/quix.md).

On Windows, `pwsh -File scripts/verify-clean.ps1 -Offline` prepares two local clones of HEAD with a copy of uncommitted working files, installs each environment from cache and compares derived data hashes. The script does not commit or publish anything. For CI on another machine, the source copy must include all new files visible to Git. Windows results do not guarantee that Linux passes.
