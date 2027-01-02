"""Run V9 using the pinned local Dory2 checkpoint and a fresh CUDA server per depth."""
import argparse
import json
import os
from pathlib import Path
import platform
import socket
import subprocess
import sys
from uuid import uuid4

from audit_transfer import require
from replica_setup import ROOT, local_path
from run_dory import CFG, HOME, arguments, checkpoint, digest, startup, wait_ready

sys.path.insert(0, str(ROOT / "live"))
from v7 import exclusive_model


def measure(exe, model, k, device):
    run = "v9-" + str(uuid4())
    log = local_path(ROOT, Path("logs", run + "-server.log"))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    args = arguments(k, False)
    env = {key: value for key, value in os.environ.items()
           if not key.upper().startswith(("LLAMA_", "NINEROUTER_"))}
    env["PATH"] = os.pathsep.join([str(HOME / "cuda/bin"), str(HOME.parent / "infer/Lib/site-packages/torch/lib"),
                                   env["PATH"]])
    print(f"{run} k={k} {device}", flush=True)
    with log.open("xb") as stream:
        proc = subprocess.Popen([str(exe), "-m", str(model), "--host", "127.0.0.1", "--port", str(port), *args],
                                stdout=stream, stderr=subprocess.STDOUT, cwd=ROOT, env=env)
        try:
            wait_ready(proc, port, log)
            layers, offload = startup(log.read_text(encoding="utf8", errors="replace"), k, False)
            runtime = dict(source=CFG["source"], weights=CFG["weights"], revision=CFG["revision"],
                           binary=digest(exe), device=device, loops=k, layers=layers, cache=CFG["cache"],
                           offloaded=offload, args=args, platform=platform.platform(), processor=platform.processor(),
                           python=platform.python_version())
            subprocess.run(["node", "scripts/v9-dory.mts", "live", run, str(port)],
                           input=json.dumps(runtime), text=True, check=True, cwd=ROOT, env=env)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
    return run


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--loops", type=int, nargs="+", choices=CFG["loops"], default=CFG["loops"])
    opts = parser.parse_args()
    require(len(set(opts.loops)) == len(opts.loops), "Duplicate loop count")
    os.chdir(ROOT)
    exe = local_path(ROOT, Path(".local/dory/gpu/bin/llama-server.exe"))
    require(exe.is_file(), "Build the pinned CUDA llama-server first (docs/DORY.md)")
    build = json.loads(local_path(ROOT, Path(".local/dory/gpu/bin/build.json")).read_bytes())
    require(build == dict(binary=digest(exe), source=CFG["source"], sourceZip=CFG["sourceZip"]),
            "Server build does not match its manifest")
    with exclusive_model():
        model = checkpoint(local_path(ROOT, Path(".local/dory/dory.gguf")))
        local_path(ROOT, Path("logs")).mkdir(exist_ok=True)
        device = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader", "-i", "0"], text=True).strip()
        runs = [measure(exe, model, k, device) for k in opts.loops]
    print("V9 Dory:", *runs, flush=True)


if __name__ == "__main__":
    main()
