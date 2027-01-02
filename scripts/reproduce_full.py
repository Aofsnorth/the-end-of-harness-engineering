"""End-to-end V6 experimental reproduction runner (both local models, 112 trials).

Sets up the pinned local backends, fetches/verifies both model checkpoints, runs
LFM3-1.7B and Nanbeige4.3-3B sequentially via the locked `live/v6.py` runner,
audits each new log via `cli.mts v6 audit`, compares the replication against the
archived reference logs without modifying `data/v6/`, and renders a standalone
Quarto comparison report under `logs/<run-id>-report/`.
"""
import argparse
from datetime import datetime, timezone
import json
import re
import shutil
import sys

from audit_transfer import DATA, require
from replica_compare import build_comparison, read_run, verify_reference_inputs
from replica_report import render_quarto, write_report_files
from replica_setup import (
    MODELS, PI_CLI_REL, ROOT, check_output_targets, check_platform, check_sol_checkout,
    ensure_checkpoint, ensure_model_env, ensure_pi_deps, ensure_sol_checkout, env_python,
    find_exe, probe_gpu, run_step, validate_backend, validate_pi,
)
from report_lang import add_argument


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
    if info["piCliPresent"]:
        try:
            validate_pi(root)
        except (RuntimeError, ValueError, OSError) as exc:
            issues.append(str(exc))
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
        if (root / spec["env_dir"]).exists():
            try:
                validate_backend(spec, root)
            except (RuntimeError, ValueError, OSError) as exc:
                issues.append(str(exc))
        profile = json.loads((root / spec["profile"]).read_text(encoding="utf8"))
        info["modelsPresent"][key] = (root / ".local/models" / profile["revision"]).is_dir()
    return info, issues


def result_code(report):
    if not report["allIdentityMatched"]:
        return 3
    if report["totalReplicationErrors"] or any(m["runnerExitCode"] for m in report["models"]):
        return 2
    return 0


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-id", default=None, help="Unique lowercase prefix (1-50 chars).")
    parser.add_argument("--check-only", action="store_true", help="Inspect prerequisites only.")
    parser.add_argument("--audit-run", metavar="ID", help="Recheck two existing local logs without GPU.")
    parser.add_argument("--skip-install", action="store_true", help="Fail instead of installing backends.")
    parser.add_argument("--skip-fetch", action="store_true", help="Verify checkpoints without downloading.")
    add_argument(parser)
    args = parser.parse_args(argv)
    if args.audit_run and (args.run_id or args.check_only or args.skip_install or args.skip_fetch):
        parser.error("--audit-run requires only the existing run ID")
    return args


def main(argv=None):
    args = parse_args(argv)
    if args.check_only:
        info, issues = preflight()
        print(json.dumps({"info": info, "issues": issues}, indent=2))
        return 1 if issues else 0

    if args.audit_run:
        key = validate_run_id(args.audit_run)
        return evaluate(key, ROOT / "logs" / f"{key}-checked-report", None, args.lang)
    check_platform()
    run_id = validate_run_id(args.run_id or default_run_id())
    report_dir = check_output_targets(run_id)
    print("GPU:", probe_gpu(), flush=True)
    verify_reference_inputs()
    ensure_pi_deps(skip_install=args.skip_install)
    ensure_sol_checkout(skip_install=args.skip_install)
    model_envs = {}
    for spec in MODELS:
        py = ensure_model_env(spec, skip_install=args.skip_install)
        ensure_checkpoint(py, spec, skip_fetch=args.skip_fetch)
        model_envs[spec["key"]] = py

    return evaluate(run_id, report_dir, model_envs, args.lang)


def evaluate(run_id, report_dir, model_envs, lang="en"):
    if report_dir.exists():
        raise FileExistsError(f"Report already exists: {report_dir}")
    verify_reference_inputs()
    pixi = find_exe("pixi")
    exit_codes = {}
    repl_runs = {}
    orig_runs = {}
    for spec in MODELS:
        key = spec["key"]
        name = f"{run_id}-{key}"
        exit_codes[key] = None
        if model_envs is not None:
            print(f"=== Running V6 block for {spec['label']} ({name}) ===", flush=True)
            result = run_step(
                [model_envs[key], "-u", ROOT / "live/v6.py", key, name],
                # A failed post-run replay can follow a complete log and checksum.
                # Require an independent replay below and preserve the failure in the exit status.
                allow_exit_codes=(0, 1, 2),
            )
            exit_codes[key] = result.returncode
            if result.returncode:
                print(f"Runner {key} exited with {result.returncode}. Checking saved evidence.",
                      file=sys.stderr, flush=True)
        log_path = ROOT / "logs" / f"{name}.jsonl"
        require(
            log_path.is_file() and log_path.with_suffix(".jsonl.sha256").is_file(),
            f"Incomplete run: missing log or checksum for {name}",
        )
        run_step([pixi, "run", "--locked", "node", "cli.mts", "v6", "audit", log_path])
        orig_runs[key] = read_run(DATA / "v6" / f"{key}.jsonl", key)
        repl_runs[key] = read_run(log_path, key)
        require(orig_runs[key]["checksum"] != repl_runs[key]["checksum"],
                "Reference copy cannot be used as a fresh replication")

    report = build_comparison(run_id, orig_runs, repl_runs, exit_codes)
    json_path, md_path, qmd_path = write_report_files(report_dir, report, lang=lang)
    html_path = render_quarto(qmd_path)
    print(f"Comparison JSON: {json_path}")
    print(f"Comparison MD:   {md_path}")
    print(f"Quarto HTML:     {html_path}")
    print(
        f"Agreement on pass and error: {report['overallAgreedTrials']}/{report['overallTotalTrials']} "
        f"(errors: {report['totalReplicationErrors']})"
    )
    return result_code(report)


if __name__ == "__main__":
    raise SystemExit(main())
