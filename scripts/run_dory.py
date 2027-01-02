"""Launch one pinned Dory2 GGUF server per loop count and run the frozen V8 matrix."""
import argparse
from hashlib import file_digest
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import platform
import re
import shutil
import socket
import subprocess
import sys
import time
from urllib.request import urlopen
from uuid import uuid4

from audit_transfer import require
from audit_v8 import verify_adapters
from replica_setup import ROOT, local_path

CFG = json.loads((ROOT / "data/dory/study.json").read_bytes())
HOME = ROOT / ".local/dory"
LOGS = ROOT / "logs"


def digest(path):
    with path.open("rb") as handle:
        return file_digest(handle, "sha256").hexdigest()


def checkpoint(path=None):
    model = path or local_path(ROOT, Path(".local/dory/dory.gguf"))
    if path is not None:
        require(model.is_file(), "Requested checkpoint not found")
    if not model.exists():
        model.parent.mkdir(parents=True, exist_ok=True)
        url = "https://huggingface.co/{repository}/resolve/{revision}/{filename}".format(**CFG)
        temp = model.with_suffix(".part-" + uuid4().hex)
        print("Downloading", url, flush=True)
        with urlopen(url, timeout=180) as source, temp.open("xb") as out:
            shutil.copyfileobj(source, out, 1024 * 1024)
        require(digest(temp) == CFG["weights"], "Bad checkpoint download")
        temp.rename(model)
    require(model.stat().st_size == CFG["bytes"] and digest(model) == CFG["weights"],
            "Local Dory GGUF does not match the pinned revision")
    return model


def startup(text, k, cpu):
    """Check the loaded graph, since GGUF's raw metadata lists the default loop count."""
    text = re.sub(r"\x1b\[[0-9;]*m", "", text)
    layers = 28 + 24 * k
    for key, value in (("num_loops", k), ("recurrent_kv_cache_mode", CFG["cache"])):
        require(re.search(r"Using metadata override[^\n]*'dory2\." + key + r"'\s*=\s*"
                          r"(?:[0-9.]+\s+[A-Z]\s+)?" + re.escape(str(value)) + r"\b", text),
                f"Missing runtime override for {key}")
    require(re.search(r"\bn_layer\s*=\s*" + str(layers) + r"\b", text), "Wrong effective depth")
    match = re.search(r"offloaded (\d+)/(\d+) layers to GPU", text)
    count = int(match[1]) if match else 0
    require((count == 0 if cpu else count > 0 and count == int(match[2])), "Unexpected GPU offload")
    return layers, count


def wait_ready(proc, port, log):
    until = time.monotonic() + 900
    while time.monotonic() < until:
        require(proc.poll() is None, f"llama-server stopped. Check {log}")
        conn = HTTPConnection("127.0.0.1", port, timeout=3)
        try:
            conn.request("GET", "/v1/models")
            result = conn.getresponse()
            if result.status == 200:
                require([v["id"] for v in json.load(result)["data"]] == [CFG["model"]], "Wrong server alias")
                return
        except OSError:
            pass
        finally:
            conn.close()
        time.sleep(0.5)
    raise TimeoutError(f"Server did not load. Check {log}")


def arguments(k, cpu):
    return ["--alias", CFG["model"], "-ngl", "0" if cpu else "999", "--threads", str(CFG["threads"]),
            "--ctx-size", str(CFG["context"]), "--parallel", "1", "--batch-size", str(CFG["batch"]),
            "--ubatch-size", str(CFG["batch"]), "--cache-type-k", "f16", "--cache-type-v", "f16",
            "--flash-attn", "on", "--no-context-shift", "--no-cache-prompt", "--jinja", "--reasoning", "off",
            "--load-mode", "none", "--log-colors", "off", "--log-verbosity", "4",
            "--temp", str(CFG["temperature"]), "--override-kv",
            f"dory2.num_loops=int:{k},dory2.recurrent_kv_cache_mode=str:{CFG['cache']}"]


def measure(exe, model, k, cpu):
    run = "dory-" + str(uuid4())
    log = LOGS / (run + "-server.log")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    args = arguments(k, cpu)
    device = "cpu" if cpu else subprocess.check_output(
        ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader", "-i", "0"], text=True).strip()
    print(f"{run} k={k} {device}", flush=True)
    env = {key: value for key, value in os.environ.items() if not key.upper().startswith("LLAMA_")}
    env["PATH"] = os.pathsep.join([str(HOME / "cuda/bin"), str(HOME.parent / "infer/Lib/site-packages/torch/lib"),
                                   env["PATH"]])
    with log.open("xb") as stream:
        proc = subprocess.Popen([str(exe), "-m", str(model), "--host", "127.0.0.1", "--port", str(port), *args],
                                stdout=stream, stderr=subprocess.STDOUT, cwd=ROOT, env=env)
        try:
            wait_ready(proc, port, log)
            layers, offload = startup(log.read_text(encoding="utf8", errors="replace"), k, cpu)
            runtime = dict(source=CFG["source"], weights=CFG["weights"], revision=CFG["revision"],
                           binary=digest(exe), device=device, loops=k, layers=layers, cache=CFG["cache"],
                           offloaded=offload, args=args, platform=platform.platform(), processor=platform.processor(),
                           python=platform.python_version())
            subprocess.run(["node", "scripts/dory.mts", "live", run, str(port)],
                           input=json.dumps(runtime), text=True, check=True, cwd=ROOT)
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
    parser.add_argument("--loops", type=int, choices=CFG["loops"], nargs="+", default=CFG["loops"])
    parser.add_argument("--cuda", action="store_true", help="Separate full-offload replication")
    parser.add_argument("--server", type=Path)
    parser.add_argument("--weights", type=Path, help="Existing local copy of the pinned GGUF")
    parser.add_argument("--fetch-only", action="store_true")
    opts = parser.parse_args()
    require(len(set(opts.loops)) == len(opts.loops), "Duplicate loop count")
    os.chdir(ROOT)
    if opts.fetch_only:
        print(checkpoint(opts.weights))
        return
    exe = opts.server or HOME / ("gpu" if opts.cuda else "cpu") / "bin" / (
        "llama-server.exe" if os.name == "nt" else "llama-server")
    require(exe.is_file(), "Build the pinned llama-server first (docs/DORY.md)")
    build = json.loads(exe.with_name("build.json").read_bytes())
    require(build == dict(binary=digest(exe), source=CFG["source"], sourceZip=CFG["sourceZip"]),
            "Server build does not match its manifest")
    verify_adapters(ROOT)
    subprocess.run(["node", "scripts/dory.mts", "check"], check=True)
    model = checkpoint(opts.weights)
    LOGS.mkdir(exist_ok=True)
    runs = []
    bad = False
    for k in opts.loops:
        run = measure(exe.resolve(), model, k, not opts.cuda)
        runs.append(run)
        result = subprocess.run([sys.executable, "scripts/audit_dory.py", run])
        require(result.returncode in (0, 2), "Dory audit failed")
        bad |= result.returncode == 2
    subprocess.run([sys.executable, "scripts/report_dory.py", *runs], check=True)
    if bad:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
