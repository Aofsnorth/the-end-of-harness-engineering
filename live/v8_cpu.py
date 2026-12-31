"""Serve the pinned CPU Qwen checkpoint to one V8 comparison on loopback."""
import argparse
from contextlib import contextmanager
from http.server import HTTPServer
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread

sys.path.insert(0, str(Path(__file__).resolve().parent))
from portable_runtime import read_object
from portable_serve import validate_request
from v7 import (
    CPU_KEY, ROOT, ensure_pi_deps, exclusive_model, model_env, profile_for,
    provision, verify_reference_inputs,
)
from v7_http import Handler, count_tokens, measured_infer
from v7_server import annotate, load_runtime


class ComparisonHandler(Handler):
    """Retain V7's host and usage checks while allowing each arm's own text prompt."""

    def do_POST(self):
        if not self.local() or self.path not in ("/v1/count", "/v1/infer"):
            return self.send(403, {})
        try:
            lengths = self.headers.get_all("Content-Length", [])
            if (len(lengths) != 1 or not lengths[0].isdecimal() or not 1 <= int(lengths[0]) <= 65536
                    or "Transfer-Encoding" in self.headers
                    or self.headers.get_content_type() != "application/json"):
                raise ValueError("Invalid request envelope")
            body = self.rfile.read(int(lengths[0]))
            if len(body) != int(lengths[0]):
                raise ValueError("Truncated body")
            runtime = self.server.runtime
            messages = validate_request(read_object(body), runtime.info["model"])
            action = count_tokens if self.path == "/v1/count" else measured_infer
            result = action(runtime, messages)
        except (ValueError, TypeError, KeyError, RecursionError):
            return self.send(400, {"error": "Invalid request"})
        except RuntimeError:
            return self.send(500, {"error": "Inference failed"})
        self.send(200, result)


@contextmanager
def loopback(runtime):
    with HTTPServer(("127.0.0.1", 0), ComparisonHandler) as server:
        server.runtime = runtime
        worker = Thread(target=server.serve_forever, args=(0.05,), daemon=True)
        worker.start()
        try:
            yield server.server_port
        finally:
            server.shutdown()
            worker.join()


def serve(probe_only):
    profile = profile_for(CPU_KEY)
    runtime = load_runtime(CPU_KEY, profile)
    annotate(runtime, profile, "cpu")
    print("V8 CPU text probe OK", runtime.info["model"], runtime.info["revision"], flush=True)
    if probe_only:
        return 0
    with loopback(runtime) as port:
        return subprocess.run(["node", "scripts/v8.mts", "local", str(port)],
                              cwd=ROOT, check=False).returncode


def worker_env(home):
    """Resolve optional binaries before isolating home, without inheriting user settings."""
    env = model_env(CPU_KEY, home)
    binaries = {"TEOHE_OPENCODE_EXE": None, "TEOHE_OMP_EXE": None,
                "TEOHE_CLAUDE_EXE": shutil.which("claude")}
    if sys.platform == "win32" and os.environ.get("APPDATA"):
        binaries["TEOHE_OPENCODE_EXE"] = Path(os.environ["APPDATA"]) / "npm/node_modules/@opencode/cli/bin/opencode.exe"
    if sys.platform == "win32" and os.environ.get("LOCALAPPDATA"):
        binaries["TEOHE_OMP_EXE"] = Path(os.environ["LOCALAPPDATA"]) / "omp/omp.exe"
    for name, default in binaries.items():
        path = os.environ.get(name) or default
        if path and Path(path).is_absolute() and Path(path).is_file():
            env[name] = str(Path(path).resolve(strict=True))
    return env


def launch(probe_only=False):
    with exclusive_model(), TemporaryDirectory(prefix="teohe-v8-") as home:
        verify_reference_inputs()
        ensure_pi_deps()
        py = provision(CPU_KEY, profile_for(CPU_KEY))
        cmd = [py, "-I", "-B", "-u", Path(__file__).resolve(), "--worker"]
        if probe_only:
            cmd.append("--probe-only")
        return subprocess.run(cmd, cwd=ROOT, env=worker_env(Path(home)), check=False).returncode


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--probe-only", action="store_true", help="Verify real inference without a study")
    parser.add_argument("--worker", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.worker and not sys.flags.isolated:
        parser.error("The CPU worker requires isolated Python")
    raise SystemExit(serve(args.probe_only) if args.worker else launch(args.probe_only))
