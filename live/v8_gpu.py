"""Run the unchanged V8 schedule on the two isolated V6 GPU profiles in sequence."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parent))
from v7 import ROOT, ensure_pi_deps, exclusive_model, model_env, profile_for, provision, verify_reference_inputs
from v7_server import annotate, load_runtime
from v8_cpu import loopback, worker_env
from audit_v8 import verify_adapters

CONFIG = json.loads((ROOT / "data/v8/gpu.json").read_bytes())


def worker(key, run):
    if not sys.flags.isolated:
        raise RuntimeError("Worker requires isolated Python")
    profile = profile_for(key)
    runtime = load_runtime(key, profile)
    annotate(runtime, profile, CONFIG["device"])
    print("Verified GPU probe", runtime.info["model"], runtime.info["format"], flush=True)
    with loopback(runtime) as port:
        subprocess.run(["node", "scripts/v8-gpu.mts", "live", run, key, str(port)], cwd=ROOT, check=True)


def launch(key):
    run = "v8gpu-" + str(uuid4())
    print("Starting", key, run, flush=True)
    with TemporaryDirectory(prefix="teohe-v8gpu-") as tmp:
        home = Path(tmp)
        env = model_env(key, home)
        # Reuse only the absolute CLI paths, never the CPU visibility override.
        env.update({k: v for k, v in worker_env(home).items()
                    if k.startswith("TEOHE_") and k.endswith("_EXE")})
        py = provision(key, profile_for(key))
        subprocess.run([py, "-I", "-B", "-u", Path(__file__).resolve(), "--profile", key, "--worker", run],
                       cwd=ROOT, env=env, check=True)
    return run


def main():
    os.chdir(ROOT)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=CONFIG["profiles"])
    parser.add_argument("--worker", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.worker:
        if not args.profile:
            parser.error("Worker needs a profile")
        worker(args.profile, args.worker)
        return
    runs = []
    bad = False
    with exclusive_model():
        verify_reference_inputs()
        verify_adapters(ROOT)
        ensure_pi_deps()
        subprocess.run(["node", "scripts/v8-gpu.mts", "check"], check=True)
        for key in [args.profile] if args.profile else CONFIG["profiles"]:
            run = launch(key)
            runs.append(run)
            status = subprocess.run([sys.executable, "scripts/audit_v8_gpu.py", run]).returncode
            if status not in (0, 2):
                raise RuntimeError("Replay failed for " + run)
            bad |= status == 2
    subprocess.run([sys.executable, "scripts/report_v8_gpu.py", *runs], check=True)
    if bad:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
