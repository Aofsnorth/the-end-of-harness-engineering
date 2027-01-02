# Re-running TEOHE

English · [Bahasa Indonesia](toolchain.id.md)

Start in the main directory of a clean copy. Prepare Git, [Pixi](https://pixi.prefix.dev/latest/installation/) 0.87.0 and internet access to fetch packages for the first time. Run the following two commands.

```sh
pixi install --locked
pixi run reproduce
```

The [`--locked` option](https://pixi.prefix.dev/latest/reference/cli/pixi/install/) stops installation if the manifest and lock do not match. The second command installs npm packages, restores the [verified archive](adr/archived-inputs.md), checks types, formatting and lint, runs tests, recomputes results and renders reports. This command also runs **local Qwen inference on CPU**. When the cache is empty, prepare about 988 MB for weights plus additional space for libraries and the environment. Read the [CPU guide](../live/cpu/README.md) before downloading.

Open `reports/capstone.html` for the archive analysis. Reports of earlier studies and the presentation are in `reports/index.html` and `reports/slides.html`. CPU inference produces `logs/cpu-…-report/cpu.html` and the [V7 pilot](V7.md) in `reports/v7.html`. Both use the verified Qwen weights, in separate processes. Check the run ID and exit code before citing results. Files from old trials may remain after a failure.

## Tools and platform

| Source | Pinned version | Purpose |
| --- | --- | --- |
| `pixi.lock`, conda-forge | Node.js 26.15.1, Node's bundled npm (11.21.3 on Windows) | CLI, TypeScript execution without a separate transpile step and tests |
| `pixi.lock` | TypeScript 5.9.3, Biome 2.6.9 | Type checking without emit, lint and format |
| `pixi.lock` | Python 3.12.16, Quarto 1.10.20, Deno 2.7.14, Pandoc 3.10 | Interpreter for local utilities and the document renderer. Reports do not require Jupyter |
| `pixi.lock`, `live/cpu/uv.lock` | uv 0.14.0, PyTorch 2.10.0+cpu, Transformers 4.57.6 | CPU demo on Windows AMD64 or Linux x86_64 with glibc 2.28 or newer |
| `live/pi/package-lock.json` | Pi matching the version and bundle SHA-256 in both V6 archives | Model connector for new inference |
| `package-lock.json`, npm | `@types/node` 26.6.12, `quickjs-emscripten` 0.32.0 and transitive dependencies | Node types and a separate WebAssembly-based JavaScript engine |

Local testing uses Windows x86-64. The Pixi resolver also creates a `linux-64` lock. The [Reproduce](../.github/workflows/reproduce.yml) workflow sets up Windows and Ubuntu on separate GitHub runners without taking environment caches from earlier jobs. A successfully created lock does not prove that Linux tests have passed. See the [project status](STATUS.md) for experiment evidence and validation limits.

The initial pilot used Node 26.7.0 from the system. `pixi search nodejs -p win-64 -l -1` does not list that version. The new lock uses version 26.15.1, which is available on both platforms. To see which versions are actually selected, use `pixi run node -v`, `pixi run npm -v`, `pixi run python --version`, `pixi run biome --version` and `pixi run quarto --version`. On Windows, `pixi run where.exe node npm tsc quarto python biome` shows the resolved paths. Make sure the first entry is in the Pixi environment.

The `tsc.cmd` launcher from the Windows package fails on folder names with spaces. The `typecheck` task runs the TypeScript CLI file directly using Node in the Pixi prefix. The `quarto.cmd` launcher has a similar problem and the DOM plugin default points to the build directory. The `render` task on Windows calls `quarto.js` from the same package through the pinned Deno, with a quoted path. Both platforms use the Pixi-enabled DOM plugin. The renderer has local permission to run reporting tools. Use trusted project documents; do not put model output code in executable blocks.

## Tracing failures

| Command | Scope |
| --- | --- |
| `pixi run --dry-run reproduce` | Show the work sequence without running it |
| `pixi run inputs` | Fetch or verify archives and checksums against `metadata/raw-sha256.json` |
| `pixi run reproduce-offline` | Tests, analysis, audit, reports and slides from the archive only. Does not run a model |
| `pixi run reproduce-cpu` | Only the Qwen inference demo and checks on new results |
| `pixi run reproduce-full` | Archive analysis and replication of both main models on Windows x64 with an NVIDIA GPU. See [LIVE](LIVE.md) |
| `pixi run prompt-audit` | Check the model, message shape, tools and token counts in the V6 archive |
| `pixi run typecheck` | Strict TypeScript, including library types. DOM declarations are needed for WebAssembly types |
| `pixi run format-check`, `pixi run lint` | `.mts` code in the root, `src`, `scripts`, and `tests`. Lint warnings fail the task |
| `pixi run format` | **Writes** LF formatting over the same scope. Biome can also format its own configuration |
| `pixi run test` | Root Node tests and every `tests/*.test.mts`. Synthetic tests only prove component behavior |
| `pixi run test-runtime` | Python tests in `tests/test_*.py` |
| `pixi run check` | Combined code checks and Node and Python tests |
| `pixi run capstone` | Recompute and audit V6 results, then render `reports/capstone.qmd` |
| `pixi run analyze`, `pixi run report` | Analysis only or analysis followed by rendering additional reports and slides |
| `pixi run demo`, `pixi run smoke`, `pixi run integration` | Synthetic demo. The last two commands require Pi and the local SoL-Pi extension |
| `pixi run live` with CLI arguments in [LIVE](LIVE.md) | New inference. Model weights, local server, PyTorch, Pi and extensions are separate from the analysis environment |

Every task that needs JavaScript packages depends on [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/). This command replaces `node_modules` according to the lock and refuses differences with `package.json`. The installation disables package scripts. Run one installation process per working copy so that reinstallation does not disturb other processes.

## Repeating without downloading npm packages

After one reproduction with internet, use the same cache and environment. The `reproduce-offline` task name refers to analysis without inference. When the archive is not yet present, the script tries local Git objects then HTTPS. First run `pixi run --locked python scripts/fetch_data.py --offline` to restore the archive without downloads. Stop the procedure if that command fails. In a new PowerShell session run

```powershell
$env:npm_config_offline = 'true'
pixi run --locked reproduce-offline
```

On Linux use `npm_config_offline=true pixi run --locked reproduce-offline`. [Offline npm](https://docs.npmjs.com/cli/v11/using-npm/config/#offline) mode fails if the cache is incomplete. The standard `--prefer-offline` option allows downloads that are still needed. If the cache is empty, run the two initial installation commands again while connected. The npm offline flag applies to npm only. It does not block the network at the operating system level.

On 29 December 2026, a tool test in a temporary Windows directory with spaces checked the locked installation, detection of CRLF changes by the formatter, testing of root and subfolder files, QuickJS loading, ignoring files outside the scope, and HTML output locations. Repeats with a filled cache, npm offline mode and an unreachable HTTP/S proxy also succeeded on that fixture. This test is separate from full project reproduction and from assessing model ability.
