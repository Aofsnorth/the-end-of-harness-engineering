"""Create the isolated, locked CPU environment and launch one V6 demonstration."""
import argparse
import os
from pathlib import Path
import platform
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "live" / "cpu"


def isolated_env(root=ROOT):
    folder = root / ".local" / "cpu"
    if any(p.is_symlink() or p.is_junction() for p in (folder.parent, folder)):
        raise ValueError("Unexpected CPU environment link")
    env = dict(os.environ)
    env.update(
        UV_PROJECT_ENVIRONMENT=str(folder), CUDA_VISIBLE_DEVICES="",
        HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", USE_HUB_KERNELS="0",
        TOKENIZERS_PARALLELISM="false", OMP_NUM_THREADS="2", MKL_NUM_THREADS="2",
        OPENBLAS_NUM_THREADS="2", RAYON_NUM_THREADS="2",
    )
    for key in ("PYTHONPATH", "PYTHONHOME", "VIRTUAL_ENV", "UV_ACTIVE", "UV_NO_SYNC"):
        env.pop(key, None)
    return folder, env


def launch(run_id):
    if (sys.platform, platform.machine().lower()) not in (("win32", "amd64"), ("linux", "x86_64")):
        raise RuntimeError("CPU demo requires Windows AMD64 or Linux x86_64")
    if run_id is not None and not re.fullmatch("[a-z0-9-]{1,60}", run_id):
        raise ValueError("Invalid CPU run ID")
    folder, env = isolated_env()
    executable = folder / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    subprocess.run(
        ["uv", "sync", "--project", str(PROJECT), "--locked", "--no-build",
         "--no-python-downloads", "--python", sys.executable, "--link-mode", "copy"],
        cwd=ROOT, env=env, check=True,
    )
    args = [executable, "-I", "-B", "-u", PROJECT / "serve.py"]
    if run_id is not None:
        args.append(run_id)
    return subprocess.run(args, cwd=ROOT, env=env, check=False).returncode


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("run_id", nargs="?")
    mode.add_argument("--probe-only", action="store_true", help="Load the model and test a text request.")
    raise SystemExit(launch(parser.parse_args().run_id))
