"""End-to-end V6 experimental reproduction runner (both local models, 112 trials).

Sets up the pinned local backends, fetches/verifies both model checkpoints, runs
LFM3-1.7B and Nanbeige4.3-3B sequentially via the locked `live/v6.py` runner,
audits each new log via `cli.mts v6 audit`, compares the replication against the
archived reference logs without modifying `data/v6/`, and renders a standalone
Quarto comparison report under `logs/<run-id>-report/`.
"""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from audit_transfer import DATA, require
from audit_v6 import ARMS, TARGET, aggregate, check_usage, compare

SOL_URL = "https://github.com/NVlabs/SoL-Pi.git"
SOL_REV = "9f549646f846df9a8c51980eaf0a399c31bc58d2"
PYTORCH_CU128_INDEX = "https://download.pytorch.org/whl/cu128"
INFER_PYTHON_VERSION = "3.12.15"
PI_CLI_REL = Path("live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js")
SOL_DIR_REL = Path(".local/sol")
SOL_ENTRY_REL = SOL_DIR_REL / "src/sol-pi/index.ts"
MODELS = (
    {
        "key": "lfm3",
        "label": "LFM3-1.7B",
        "env_dir": Path(".local/infer"),
        "requirements": Path("live/requirements-win.txt"),
        "profile": Path("data/profiles/lfm3.json"),
        "fetch_cmd": ("live/fetch_profile.py", "data/profiles/lfm3.json"),
        "verify_cmd": (
            "-c",
            "import sys; sys.path.insert(0, 'live'); "
            "from portable_runtime import load_profile, verify_checkpoint; "
            "print(verify_checkpoint(load_profile('data/profiles/lfm3.json')))",
        ),
        "pip_check": False,
    },
    {
        "key": "nanbeige",
        "label": "Nanbeige4.3-3B",
        "env_dir": Path(".local/nan-infer"),
        "requirements": Path("live/requirements-nanbeige-win.txt"),
        "profile": Path("data/profiles/nanbeige.json"),
        "fetch_cmd": ("live/nanbeige_checkpoint.py", "--fetch"),
        "verify_cmd": ("live/nanbeige_checkpoint.py",),
        "pip_check": True,
    },
)
ARM_LABELS = {
    "pi": "Pi",
    "retry4": "Retry",
    "formatRetry": "Retry + format",
    "teohe4": "V4",
    "teohe5": "V5",
    "local6": "V6 local",
    "teohe6": "V6",
}


def validate_run_id(run_id):
    if not isinstance(run_id, str) or not re.fullmatch(r"[a-z0-9-]{1,50}", run_id):
        raise ValueError(
            "Invalid --run-id: use 1-50 lowercase ASCII letters, digits, or hyphens "
            "(leaving room for -lfm3/-nanbeige suffixes)."
        )
    return run_id


def default_run_id():
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    return f"repro-v6-{stamp}"


def find_exe(name):
    found = shutil.which(name)
    if not found:
        raise FileNotFoundError(f"Required executable not found on PATH: {name}")
    return found


def run_step(cmd, *, cwd=ROOT, env=None, allow_exit_codes=(0,), capture=False):
    print("+", " ".join(str(part) for part in cmd), flush=True)
    result = subprocess.run(
        [str(part) for part in cmd],
        cwd=str(cwd),
        env=env,
        text=True,
        capture_output=capture,
        check=False,
    )
    if result.returncode not in allow_exit_codes:
        detail = f"\n{result.stderr.strip()}" if capture and result.stderr else ""
        raise RuntimeError(f"Command failed with exit code {result.returncode}: {cmd[0]}{detail}")
    return result


def env_python(env_dir, root=ROOT):
    return root / env_dir / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")


def check_sol_checkout(root=ROOT):
    sol_dir = root / SOL_DIR_REL
    entry = root / SOL_ENTRY_REL
    if not sol_dir.exists():
        return False, f"Missing {SOL_DIR_REL}"
    if not (sol_dir / ".git").exists() or not entry.is_file():
        raise RuntimeError(f"Incomplete or invalid SoL-Pi checkout at {sol_dir}")
    if (sol_dir / "node_modules").exists():
        raise RuntimeError(f"Unexpected node_modules inside {sol_dir}; remove it before running.")
    git = find_exe("git")
    head = run_step([git, "-C", sol_dir, "rev-parse", "HEAD"], capture=True).stdout.strip()
    if head != SOL_REV:
        raise RuntimeError(f"Unexpected SoL-Pi HEAD {head}; expected {SOL_REV}")
    dirty = run_step([git, "-C", sol_dir, "status", "--porcelain"], capture=True).stdout.strip()
    if dirty:
        raise RuntimeError(f"Dirty SoL-Pi checkout at {sol_dir}:\n{dirty}")
    return True, f"SoL-Pi pinned at {SOL_REV}"


def ensure_sol_checkout(skip_install=False, root=ROOT):
    ok, msg = check_sol_checkout(root)
    if ok:
        print("OK", msg, flush=True)
        return
    if skip_install:
        raise RuntimeError(f"{msg} (re-run without --skip-install)")
    git = find_exe("git")
    sol_dir = root / SOL_DIR_REL
    sol_dir.parent.mkdir(parents=True, exist_ok=True)
    run_step([git, "clone", SOL_URL, sol_dir])
    run_step([git, "-C", sol_dir, "checkout", "--detach", SOL_REV])
    ok, msg = check_sol_checkout(root)
    require(ok, f"SoL-Pi setup failed: {msg}")
    print("OK", msg, flush=True)


def ensure_pi_deps(skip_install=False, root=ROOT):
    cli = root / PI_CLI_REL
    if cli.is_file():
        print("OK local Pi CLI found:", PI_CLI_REL, flush=True)
        return
    if skip_install:
        raise RuntimeError(f"Missing {PI_CLI_REL} (re-run without --skip-install)")
    npm = find_exe("npm")
    run_step([npm, "ci", "--prefix", root / "live/pi", "--ignore-scripts", "--no-fund", "--no-audit"])
    require(cli.is_file(), f"Pi CLI still missing after npm ci: {PI_CLI_REL}")


def ensure_model_env(spec, skip_install=False, root=ROOT):
    py = env_python(spec["env_dir"], root)
    if py.is_file():
        print("OK Python env found:", spec["env_dir"], flush=True)
        return py
    if skip_install:
        raise RuntimeError(f"Missing {spec['env_dir']} (re-run without --skip-install)")
    uv = find_exe("uv")
    run_step([uv, "venv", root / spec["env_dir"], "--python", INFER_PYTHON_VERSION])
    install_cmd = [
        uv,
        "pip",
        "install",
        "--python",
        py,
        "-r",
        root / spec["requirements"],
        "--extra-index-url",
        PYTORCH_CU128_INDEX,
        "--index-strategy",
        "unsafe-best-match",
        "--only-binary",
        ":all:",
    ]
    run_step(install_cmd)
    if spec["pip_check"]:
        run_step([uv, "pip", "check", "--python", py])
    require(py.is_file(), f"Python env missing after install: {py}")
    return py


def verify_reference_inputs(data_dir=DATA):
    plan_path = data_dir / "v6/plan.json"
    index_path = data_dir / "v6/index.json"
    require(plan_path.is_file() and index_path.is_file(), "Missing V6 plan or catalog index")
    plan_hash = file_digest_lf(plan_path)
    index = json.loads(index_path.read_text(encoding="utf8"))
    require(index["plan"] == plan_hash, "data/v6/index.json plan digest mismatch")
    for spec in MODELS:
        log = data_dir / "v6" / f"{spec['key']}.jsonl"
        text = log.read_text(encoding="utf8").replace("\r\n", "\n")
        digest = sha256(text.encode("utf8")).hexdigest()
        expected = log.with_suffix(".jsonl.sha256").read_text(encoding="utf8").strip()
        require(digest == expected == index["logs"][spec["key"]], f"Reference checksum mismatch: {log}")
    return plan_hash


def file_digest_lf(path):
    text = path.read_text(encoding="utf8").replace("\r\n", "\n")
    return sha256(text.encode("utf8")).hexdigest()


def probe_gpu():
    smi = find_exe("nvidia-smi")
    out = run_step(
        [smi, "--query-gpu=name,driver_version,memory.total,memory.free", "--format=csv,noheader"],
        capture=True,
    ).stdout.strip()
    require(bool(out), "nvidia-smi returned no GPU devices")
    return out


def check_platform():
    if sys.platform != "win32":
        raise RuntimeError(
            "The pinned GPU backend lockfiles (live/requirements-win.txt and "
            "live/requirements-nanbeige-win.txt) currently target Windows x64 CUDA 12.8. "
            "Use pixi run reproduce-offline on non-Windows hosts."
        )


def check_output_targets(run_id, root=ROOT):
    logs = root / "logs"
    report_dir = logs / f"{run_id}-report"
    targets = [report_dir]
    for spec in MODELS:
        base = logs / f"{run_id}-{spec['key']}"
        targets.extend([base.with_suffix(".jsonl"), base.with_suffix(".jsonl.sha256")])
    existing = [str(p.relative_to(root)) for p in targets if p.exists()]
    if existing:
        raise FileExistsError(f"Refusing to overwrite existing replication outputs: {', '.join(existing)}")
    return report_dir


def preflight(root=ROOT, data_dir=DATA):
    issues = []
    info = {}
    try:
        check_platform()
        info["platform"] = sys.platform
    except Exception as exc:
        issues.append(str(exc))
    for tool in ("git", "pixi", "uv", "npm", "deno"):
        try:
            info[tool] = find_exe(tool)
        except Exception as exc:
            issues.append(str(exc))
    try:
        info["gpu"] = probe_gpu()
    except Exception as exc:
        issues.append(str(exc))
    try:
        info["planHash"] = verify_reference_inputs(data_dir)
    except Exception as exc:
        issues.append(str(exc))
    try:
        free_gb = shutil.disk_usage(root).free / (1024**3)
        info["freeDiskGb"] = round(free_gb, 2)
    except Exception as exc:
        issues.append(str(exc))
    info["piCliPresent"] = (root / PI_CLI_REL).is_file()
    try:
        sol_ok, sol_msg = check_sol_checkout(root)
        info["sol"] = sol_msg
        if not sol_ok:
            info["solReady"] = False
        else:
            info["solReady"] = True
    except Exception as exc:
        info["solReady"] = False
        issues.append(str(exc))
    info["envs"] = {}
    info["modelsPresent"] = {}
    for spec in MODELS:
        key = spec["key"]
        info["envs"][key] = env_python(spec["env_dir"], root).is_file()
        profile = json.loads((root / spec["profile"]).read_text(encoding="utf8"))
        info["modelsPresent"][key] = (root / ".local/models" / profile["revision"]).is_dir()
    return info, issues


def ensure_checkpoint(py, spec, skip_fetch=False, root=ROOT):
    cmd = [py, *spec["verify_cmd"]] if skip_fetch else [py, *spec["fetch_cmd"]]
    run_step(cmd, cwd=root)


def read_run(path, key, data_dir=DATA):
    text = path.read_text(encoding="utf8").replace("\r\n", "\n")
    digest = sha256(text.encode("utf8")).hexdigest()
    expected = path.with_suffix(".jsonl.sha256").read_text(encoding="utf8").strip()
    require(digest == expected, f"Checksum mismatch for {path}")
    head, *rows = (json.loads(line) for line in text.splitlines())
    plan_path = data_dir / "v6/plan.json"
    plan = json.loads(plan_path.read_text(encoding="utf8"))
    profile = json.loads((data_dir / "profiles" / f"{key}.json").read_text(encoding="utf8"))
    engine = head["engine"]
    require(head["schema"] == "TEOHE-v6-1", f"Unexpected schema in {path}")
    require(head["source"] == "local-inference" and head["key"] == key, f"Unexpected run identity in {path}")
    require(head["plan"] == file_digest_lf(plan_path), f"Plan digest mismatch in {path}")
    require(head["evaluator"] == plan["evaluator"], f"Evaluator digest mismatch in {path}")
    require(head["limits"] == plan["limits"], f"Limits mismatch in {path}")
    require(head["pi"]["version"] == "1.12.0", f"Unexpected Pi version in {path}")
    require(
        head["policy"]["pack"] == "disabled" and head["policy"]["toolsExecuted"] == 0,
        f"Unexpected tool policy in {path}",
    )
    require(all(engine[k] == v for k, v in profile.items()), f"Profile mismatch in {path}")
    if key == "nanbeige":
        require(engine.get("effectiveMode") == "greedy_search", f"Wrong decoding mode in {path}")
    setup_ms = head["setup"]["ms"]
    require(type(setup_ms) is int and setup_ms >= 0, f"Invalid setup duration in {path}")
    require(len(rows) == len(plan["order"]), f"Incomplete schedule in {path}: {len(rows)} rows")
    results = {arm: {} for arm in ARMS}
    for slot, row in zip(plan["order"], rows, strict=True):
        require(row["arm"] == slot["arm"] and row["task"] == slot["task"], f"Schedule mismatch in {path}")
        require(row["task"] not in results[row["arm"]], f"Duplicate trial in {path}")
        check_usage(row)
        results[row["arm"]][row["task"]] = row["result"]
    totals = {
        arm: aggregate(group, setup_ms if arm in ("local6", TARGET) else 0)
        for arm, group in results.items()
    }
    contrasts = {
        arm: compare(arm, results, totals, setup_ms)
        for arm in ARMS
        if arm != TARGET
    }
    return {
        "path": str(path),
        "checksum": digest,
        "key": key,
        "model": profile["model"],
        "revision": profile["revision"],
        "plan": head["plan"],
        "evaluator": head["evaluator"],
        "limits": head["limits"],
        "piVersion": head["pi"]["version"],
        "sol": head["pi"]["sol"],
        "environment": head.get("environment", {}),
        "setupMs": setup_ms,
        "policy": head["setup"]["policy"],
        "hardware": engine.get("hardware"),
        "cuda": engine.get("cuda"),
        "torch": engine.get("torch"),
        "transformers": engine.get("transformers"),
        "results": results,
        "totals": totals,
        "contrasts": contrasts,
    }


def compare_model(orig, repl):
    require(orig["key"] == repl["key"], "Mismatched model keys")
    identity = {
        "model": orig["model"] == repl["model"],
        "revision": orig["revision"] == repl["revision"],
        "plan": orig["plan"] == repl["plan"],
        "evaluator": orig["evaluator"] == repl["evaluator"],
        "limits": orig["limits"] == repl["limits"],
        "piVersion": orig["piVersion"] == repl["piVersion"],
        "sol": orig["sol"] == repl["sol"],
        "calibrationPolicy": orig["policy"] == repl["policy"],
    }
    mismatches = []
    agreed = 0
    total_trials = 0
    for arm in ARMS:
        for task in sorted(orig["results"][arm]):
            total_trials += 1
            o = orig["results"][arm][task]
            r = repl["results"][arm][task]
            if o["pass"] == r["pass"]:
                agreed += 1
            else:
                mismatches.append(
                    {
                        "arm": arm,
                        "task": task,
                        "originalPass": o["pass"],
                        "replicationPass": r["pass"],
                        "originalError": o["error"],
                        "replicationError": r["error"],
                    }
                )
    arms_summary = []
    for arm in ARMS:
        o = orig["totals"][arm]
        r = repl["totals"][arm]
        arms_summary.append(
            {
                "arm": arm,
                "label": ARM_LABELS[arm],
                "n": o["n"],
                "originalPassed": o["passed"],
                "replicationPassed": r["passed"],
                "deltaPassed": r["passed"] - o["passed"],
                "originalErrors": o["errors"],
                "replicationErrors": r["errors"],
                "originalCalls": o["calls"],
                "replicationCalls": r["calls"],
                "originalTokens": o["tokens"],
                "replicationTokens": r["tokens"],
                "originalMs": o["ms"],
                "replicationMs": r["ms"],
                "deltaMs": r["ms"] - o["ms"],
                "originalChargedMsPerPass": o["chargedMsPerPass"],
                "replicationChargedMsPerPass": r["chargedMsPerPass"],
                "originalTokensPerPass": o["tokensPerPass"],
                "replicationTokensPerPass": r["tokensPerPass"],
            }
        )
    primary_orig = orig["contrasts"]["teohe4"]
    primary_repl = repl["contrasts"]["teohe4"]
    return {
        "key": orig["key"],
        "model": orig["model"],
        "revision": orig["revision"],
        "originalChecksum": orig["checksum"],
        "replicationChecksum": repl["checksum"],
        "identity": identity,
        "allIdentityMatched": all(identity.values()),
        "originalSetupMs": orig["setupMs"],
        "replicationSetupMs": repl["setupMs"],
        "originalHardware": orig["hardware"],
        "replicationHardware": repl["hardware"],
        "originalEnvironment": orig["environment"],
        "replicationEnvironment": repl["environment"],
        "agreedTrials": agreed,
        "totalTrials": total_trials,
        "mismatches": mismatches,
        "arms": arms_summary,
        "primaryContrastV6VsV4": {
            "original": primary_orig,
            "replication": primary_repl,
        },
        "totalErrors": sum(r["errors"] for r in repl["totals"].values()),
    }


def build_comparison(run_id, orig_runs, repl_runs, exit_codes):
    models = []
    agreed = 0
    total = 0
    for spec in MODELS:
        key = spec["key"]
        item = compare_model(orig_runs[key], repl_runs[key])
        item["runnerExitCode"] = exit_codes[key]
        models.append(item)
        agreed += item["agreedTrials"]
        total += item["totalTrials"]
    return {
        "schema": "TEOHE-reproduction-v6-1",
        "runId": run_id,
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
        "models": models,
        "overallAgreedTrials": agreed,
        "overallTotalTrials": total,
        "allIdentityMatched": all(m["allIdentityMatched"] for m in models),
        "totalReplicationErrors": sum(m["totalErrors"] for m in models),
    }


def fmt_sec(ms):
    return "NA" if ms is None else f"{ms / 1000:.2f}"


def fmt_num(val):
    return "NA" if val is None else f"{val:.1f}"


def fmt_p(val):
    return "NA" if val is None else f"{val:.4f}"


def format_markdown(report, *, quarto=False):
    lines = []
    if quarto:
        lines.extend(
            [
                "---",
                f'title: "TEOHE V6 End-to-End Reproduction ({report["runId"]})"',
                "format:",
                "  html:",
                "    embed-resources: true",
                "---",
                "",
            ]
        )
    else:
        lines.append(f"# TEOHE V6 End-to-End Reproduction ({report['runId']})")
        lines.append("")
    lines.extend(
        [
            f"Generated at: `{report['generatedAtUtc']}`",
            "",
            f"- Overall trial pass agreement vs archived reference: **{report['overallAgreedTrials']}/{report['overallTotalTrials']}**",
            f"- Identity checks matched (plan, evaluator, revision, limits, calibration, Pi, SoL-Pi): **{'Yes' if report['allIdentityMatched'] else 'No'}**",
            f"- Recorded infrastructure errors in replication: **{report['totalReplicationErrors']}**",
            "",
            "> Actual replication outcomes are reported as observed without altering scores or overwriting `data/v6/`. Differences in hardware, driver, numerical precision, or background load can affect generated responses and wall-clock latency.",
            "",
        ]
    )
    for model in report["models"]:
        lines.extend(
            [
                f"## {model['model']}",
                "",
                f"- Revision: `{model['revision']}`",
                f"- Reference SHA-256: `{model['originalChecksum']}`",
                f"- Replication SHA-256: `{model['replicationChecksum']}`",
                f"- Runner exit code: `{model['runnerExitCode']}`",
                f"- Hardware: `{model['originalHardware']}` -> `{model['replicationHardware']}`",
                f"- Calibration setup: `{model['originalSetupMs']} ms` -> `{model['replicationSetupMs']} ms`",
                f"- Trial pass agreement: **{model['agreedTrials']}/{model['totalTrials']}**",
                "",
                "| Strategy | Orig pass | Repl pass | Delta | Repl err | Orig s/pass | Repl s/pass | Orig tok/pass | Repl tok/pass | Orig s | Repl s |",
                "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
            ]
        )
        for arm in model["arms"]:
            lines.append(
                f"| {arm['label']} | {arm['originalPassed']}/{arm['n']} | "
                f"{arm['replicationPassed']}/{arm['n']} | {arm['deltaPassed']:+d} | "
                f"{arm['replicationErrors']} | {fmt_sec(arm['originalChargedMsPerPass'])} | "
                f"{fmt_sec(arm['replicationChargedMsPerPass'])} | {fmt_num(arm['originalTokensPerPass'])} | "
                f"{fmt_num(arm['replicationTokensPerPass'])} | {fmt_sec(arm['originalMs'])} | "
                f"{fmt_sec(arm['replicationMs'])} |"
            )
        po = model["primaryContrastV6VsV4"]["original"]
        pr = model["primaryContrastV6VsV4"]["replication"]
        lines.extend(
            [
                "",
                "### Primary contrast: V6 vs V4",
                "",
                "| Run | Wins | Ties | Losses | McNemar exact p | Dominates | Break-even tasks |",
                "|---|---:|---:|---:|---:|---|---:|",
                f"| Reference | {po['wins']} | {po['ties']} | {po['losses']} | {fmt_p(po['exact'])} | {'Yes' if po['dominates'] else 'No'} | {po['breakEvenTasks'] if po['breakEvenTasks'] is not None else 'NA'} |",
                f"| Replication | {pr['wins']} | {pr['ties']} | {pr['losses']} | {fmt_p(pr['exact'])} | {'Yes' if pr['dominates'] else 'No'} | {pr['breakEvenTasks'] if pr['breakEvenTasks'] is not None else 'NA'} |",
                "",
            ]
        )
        if model["mismatches"]:
            lines.extend(
                [
                    "### Differing task outcomes",
                    "",
                    "| Arm | Task | Orig pass | Repl pass | Repl error |",
                    "|---|---|---|---|---|",
                ]
            )
            for m in model["mismatches"]:
                err = m["replicationError"] or ""
                lines.append(
                    f"| {m['arm']} | {m['task']} | {m['originalPass']} | {m['replicationPass']} | `{err}` |"
                )
            lines.append("")
        else:
            lines.extend(["No task-level pass mismatches against the reference archive.", ""])
        failed_ids = [k for k, v in model["identity"].items() if not v]
        if failed_ids:
            lines.extend([f"Identity mismatches: `{', '.join(failed_ids)}`", ""])
    return "\n".join(lines).rstrip() + "\n"


def write_report_files(report_dir, report):
    report_dir.mkdir(parents=True, exist_ok=False)
    json_path = report_dir / "comparison.json"
    md_path = report_dir / "comparison.md"
    qmd_path = report_dir / "replication.qmd"
    json_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8", newline="\n")
    md_path.write_text(format_markdown(report, quarto=False), encoding="utf8", newline="\n")
    qmd_path.write_text(format_markdown(report, quarto=True), encoding="utf8", newline="\n")
    return json_path, md_path, qmd_path


def render_quarto(qmd_path):
    env = dict(os.environ)
    if sys.platform == "win32":
        prefix = os.environ.get("CONDA_PREFIX")
        dom = os.environ.get("DENO_DOM_PLUGIN")
        if prefix and dom:
            deno = find_exe("deno")
            bin_dir = Path(prefix) / "Library/bin"
            quarto_js = bin_dir / "quarto.js"
            env.update(
                QUARTO_BIN_PATH=str(bin_dir),
                QUARTO_DENO_DOM=dom,
                DENO_NO_UPDATE_CHECK="1",
            )
            cmd = [
                deno,
                "run",
                "--cached-only",
                "--unstable-kv",
                "--unstable-ffi",
                "--no-config",
                "--no-lock",
                "--allow-all",
                "--no-check",
                "--v8-flags=--enable-experimental-regexp-engine",
                quarto_js,
                "render",
                qmd_path.name,
            ]
        else:
            cmd = [find_exe("quarto"), "render", qmd_path.name]
    else:
        if "DENO_DOM_PLUGIN" in os.environ:
            env["QUARTO_DENO_DOM"] = os.environ["DENO_DOM_PLUGIN"]
        cmd = [find_exe("quarto"), "render", qmd_path.name]
    run_step(cmd, cwd=qmd_path.parent, env=env)
    html_path = qmd_path.with_suffix(".html")
    require(html_path.is_file(), f"Quarto output missing: {html_path}")
    return html_path


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-id", default=None, help="Unique lowercase prefix (1-50 chars).")
    parser.add_argument("--check-only", action="store_true", help="Inspect prerequisites only.")
    parser.add_argument("--skip-install", action="store_true", help="Fail instead of installing backends.")
    parser.add_argument("--skip-fetch", action="store_true", help="Verify checkpoints without downloading.")
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    if args.check_only:
        info, issues = preflight()
        print(json.dumps({"info": info, "issues": issues}, indent=2))
        return 1 if issues else 0

    check_platform()
    run_id = validate_run_id(args.run_id or default_run_id())
    report_dir = check_output_targets(run_id)
    verify_reference_inputs()
    print("GPU:", probe_gpu(), flush=True)
    pixi = find_exe("pixi")

    ensure_pi_deps(skip_install=args.skip_install)
    ensure_sol_checkout(skip_install=args.skip_install)
    model_envs = {}
    for spec in MODELS:
        py = ensure_model_env(spec, skip_install=args.skip_install)
        ensure_checkpoint(py, spec, skip_fetch=args.skip_fetch)
        model_envs[spec["key"]] = py

    exit_codes = {}
    repl_runs = {}
    orig_runs = {}
    for spec in MODELS:
        key = spec["key"]
        name = f"{run_id}-{key}"
        print(f"=== Running V6 block for {spec['label']} ({name}) ===", flush=True)
        result = run_step(
            [model_envs[key], "-u", ROOT / "live/v6.py", key, name],
            allow_exit_codes=(0, 2),
        )
        exit_codes[key] = result.returncode
        log_path = ROOT / "logs" / f"{name}.jsonl"
        require(
            log_path.is_file() and log_path.with_suffix(".jsonl.sha256").is_file(),
            f"Incomplete run: missing log or checksum for {name}",
        )
        run_step([pixi, "run", "--locked", "node", "cli.mts", "v6", "audit", log_path])
        orig_runs[key] = read_run(DATA / "v6" / f"{key}.jsonl", key)
        repl_runs[key] = read_run(log_path, key)

    report = build_comparison(run_id, orig_runs, repl_runs, exit_codes)
    json_path, md_path, qmd_path = write_report_files(report_dir, report)
    html_path = render_quarto(qmd_path)
    print(f"Comparison JSON: {json_path}")
    print(f"Comparison MD:   {md_path}")
    print(f"Quarto HTML:     {html_path}")
    print(
        f"Overall trial pass agreement: {report['overallAgreedTrials']}/{report['overallTotalTrials']} "
        f"(errors: {report['totalReplicationErrors']})"
    )
    if any(code == 2 for code in exit_codes.values()):
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
