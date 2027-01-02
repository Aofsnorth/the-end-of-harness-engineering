# Optional API pilot through 9Router

English · [Bahasa Indonesia](API-PILOT.id.md)

This path sends selected public questions to a local gateway that can forward requests to a paid external provider. The default tests and GitHub Actions do not run API inference. Do not use production credentials for automated tests.

## Protocol

The [configuration](../data/api/pilot.json) records the model ID, port, temperature, maximum number of calls and answer limit. Only loopback addresses are used. Pi runs with a new session per call and a substitute local credential. Only the connector knows the gateway key. The connector checks message matching, normalizes the working directory to `/workspace`, forbids native tools and rejects redirects. Development examples may be sent for revision. The final grader remains on the local machine.

The first two tasks come from the Qwen smoke test. `py-root` was chosen because it previously distinguished strategies on LFM3. This is an exploratory check with one repetition, without blind task selection. The order is a subset of the V7 GPU plan. All four methods actually use Pi.

- `pi` gets one attempt. `retry4` can request revisions up to four calls with development feedback.
- `teohe6` and `v7Hybrid` can finish the task locally. The initial budget is 16 checks, and the baseline calibration cost is charged once per method. V7 Hybrid can add hints when needed. This pilot does not perform 16 versus 32 selection.
- Duration covers Pi launch, network, response, checks and grading. There is no subtraction of first-request time. Tokens come from the usage returned by the gateway. There is no local tokenizer count for the API model, weight version guarantee or billing figure. Recomputing the log does not send new requests.

## Running in PowerShell

Use a local checkout of branch `experiment/loopback-api-pilot`. Prepare the approved gateway on the port in the configuration. See the [environment guide](toolchain.md) for installing Pixi.

```powershell
pixi install --locked
pixi run --locked inputs
pixi run --locked deps
pixi run --locked npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
```

The following command starts a new experiment. If you already use the `NINEROUTER_KEY` environment variable, just run the Node command inside the `try` block. If not, use a private PowerShell 7 terminal.

```powershell
$env:NINEROUTER_KEY = Read-Host -MaskInput "Kunci 9Router"
try {
    pixi run --locked node scripts/api-pilot.mts live
} finally {
    Remove-Item Env:NINEROUTER_KEY
}
```

Replace the following ID with the printed run ID. For the audit, both files `logs/<id>.jsonl` and `logs/<id>.jsonl.sha256` must be available in that checkout.

```powershell
pixi run --locked python scripts/audit_api.py api-71cbded2-4819-40c3-bdc2-59395c7e3d03
```

The Node replay checks the actions, budget, hints and verdict of each trial. Python recomputes pairs, token usage and cost per solution, then saves the report `reports/<id>.md`. Service failure, missing evidence or invalid usage stops the study. Keep the partial log and the initial ID. Do not interpret partial results as a complete comparison.

## Limits of the conclusions

The requested model is `cbai/deepseek-v4.1-flash`. All responses of the first pilot report `deepseek-v4.1-flash`. The revision label 1214 comes from the project owner and is not confirmed by the response metadata. No additional hints were active during that pilot. Success on three tasks does not prove the advantage of the hybrid, compatibility with every model or the benefit of automatic calibration. Also see the [V7 methods and research foundation](adr/v7-evidence.md).
