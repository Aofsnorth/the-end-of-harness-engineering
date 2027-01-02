"""Run V9 on pinned local profiles, or replay the archived V7 Hybrid traces through V9."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parent))
from v7 import (
    CPU_KEY, ROOT, ensure_pi_deps, exclusive_model, local_path, model_env, profile_for,
    provision, verify_reference_inputs,
)
from v7_server import annotate, load_runtime
from v8_cpu import loopback, worker_env
from audit_v8 import verify_adapters

GPU_KEYS = ("lfm3", "nanbeige")
LOCAL_KEYS = (*GPU_KEYS, CPU_KEY)
TRACE_KEYS = ("dory1", "dory2", "dory3", "dory4")


def worker(key, run):
    if not sys.flags.isolated:
        raise RuntimeError("Worker requires isolated Python")
    profile = profile_for(key)
    if key == CPU_KEY:
        # CpuRuntime's fetcher downloads missing files even with HF_HUB_OFFLINE.
        # Require a complete local inventory before it verifies the hashes.
        folder = local_path(ROOT, Path(".local/models") / profile["revision"])
        if not all((folder / name).is_file() for name in profile["files"]):
            raise FileNotFoundError("V9 CPU requires the cached Qwen checkpoint")
    runtime = load_runtime(key, profile)
    annotate(runtime, profile, "cpu" if key == CPU_KEY else "cuda:0")
    print("Verified V9 probe", runtime.info["model"], runtime.info["format"], flush=True)
    with loopback(runtime) as port:
        cmd = ["node", "scripts/v9.mts", "local", run, key, str(port)]
        return subprocess.run(cmd, cwd=ROOT, check=False).returncode


def launch(key):
    run = "v9-" + str(uuid4())
    print("Starting", key, run, flush=True)
    with TemporaryDirectory(prefix="teohe-v9-") as tmp:
        home = Path(tmp)
        env = model_env(key, home)
        # Reuse only the absolute CLI paths, never the CPU visibility override.
        env.update({k: v for k, v in worker_env(home).items()
                    if k.startswith("TEOHE_") and k.endswith("_EXE")})
        py = provision(key, profile_for(key))
        subprocess.run(
            [py, "-I", "-B", "-u", Path(__file__).resolve(), "--profile", key, "--worker", run],
            cwd=ROOT, env=env, check=True,
        )
    return run


def trace(key):
    run = "v9-" + str(uuid4())
    print("Starting trace", key, run, flush=True)
    subprocess.run(["node", "scripts/v9.mts", "trace", run, key], cwd=ROOT, check=True)
    return run


def replay_and_report(runs):
    for run in runs:
        subprocess.run(["node", "scripts/v9.mts", "replay", run], cwd=ROOT, check=True)
    if runs:
        subprocess.run([sys.executable, "scripts/report_v9.py", *runs], cwd=ROOT, check=True)


def main():
    os.chdir(ROOT)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=LOCAL_KEYS)
    parser.add_argument("--trace", action="store_true", help="Simulate V9 on Dory k=1..4 traces")
    parser.add_argument("--worker", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.worker:
        if not args.profile:
            parser.error("Worker needs a profile")
        return worker(args.profile, args.worker)
    verify_adapters(ROOT)
    ensure_pi_deps()
    if args.trace:
        runs = [trace(key) for key in TRACE_KEYS]
        replay_and_report(runs)
        return 0
    if args.profile == CPU_KEY:
        # v7.provision uses the locked CPU project and inherits uv's offline setting.
        os.environ["UV_OFFLINE"] = "1"
    runs = []
    with exclusive_model():
        verify_reference_inputs()
        subprocess.run(["node", "scripts/v9.mts", "check"], cwd=ROOT, check=True)
        for key in ([args.profile] if args.profile else GPU_KEYS):
            runs.append(launch(key))
    replay_and_report(runs)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
