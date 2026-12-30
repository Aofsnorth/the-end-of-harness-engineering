"""Provision the approved text backend and launch one isolated V7 study."""
import argparse
from contextlib import contextmanager
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

import cpu
from portable_runtime import load_profile, validate_profile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from replica_compare import verify_reference_inputs
from replica_setup import (
    MODELS, PI_CLI_REL, check_platform, ensure_checkpoint, ensure_model_env,
    ensure_pi_deps, env_python, find_exe, local_path, probe_gpu,
)

CPU_KEY = "qwen-coder"
GPU_SPECS = {spec["key"]: spec for spec in MODELS}


def check_args(key, run_id, config):
    for part in (key, run_id):
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,59}", part):
            raise ValueError("Invalid profile or run identifier")
    if not re.fullmatch(r"data/v7/[a-z0-9][a-z0-9_-]*\.json", config):
        raise ValueError("Expected a local study under data/v7/")


def profile_for(key):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,59}", key):
        raise ValueError("Invalid profile identifier")
    profile = load_profile(local_path(ROOT, Path("data/profiles") / f"{key}.json"))
    if key == CPU_KEY or key in GPU_SPECS:
        source = "data/transfer-plan.json" if key == CPU_KEY else "data/v6/plan.json"
        if load_profile(ROOT / source)["profiles"][key] != profile:
            raise ValueError("Changed reference profile")
    else:
        # Extensions can use an existing, locally provisioned safetensors checkpoint.
        validate_profile(profile)
    return profile


@contextmanager
def exclusive_model(root=ROOT):
    """Serialize V7 launches per checkout, with OS release on crash."""
    lock = local_path(root, Path(".local/v7-model.lock"))
    lock.parent.mkdir(exist_ok=True)
    with lock.open("a+b") as handle:
        try:
            if sys.platform == "win32":
                import msvcrt
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise RuntimeError("Another V7 model is active or its lock is unavailable") from exc
        yield


def model_env(key, home, source=os.environ):
    inherited = ("PATH", "SystemRoot", "WINDIR", "COMSPEC", "PATHEXT", "LANG", "LC_ALL",
                 "LD_LIBRARY_PATH", "CUDA_PATH", "CUDA_VISIBLE_DEVICES")
    env = {name: source[name] for name in inherited if name in source}
    for name in ("TMP", "TEMP", "TMPDIR", "HOME", "USERPROFILE", "LOCALAPPDATA", "APPDATA"):
        env[name] = str(home)
    env.update(TEOHE_PI_JS=str(ROOT / PI_CLI_REL), HF_HOME=str(home / "hub"),
               TORCHINDUCTOR_CACHE_DIR=str(home / "inductor"),
               HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", USE_HUB_KERNELS="0",
               TOKENIZERS_PARALLELISM="false", NO_PROXY="localhost,127.0.0.1")
    if key == CPU_KEY:
        _, settings = cpu.isolated_env()
        for name in ("CUDA_VISIBLE_DEVICES", "OMP_NUM_THREADS", "MKL_NUM_THREADS",
                     "OPENBLAS_NUM_THREADS", "RAYON_NUM_THREADS"):
            env[name] = settings[name]
    return env


def provision(key, profile):
    if key == CPU_KEY:
        folder, env = cpu.isolated_env()
        subprocess.run(
            [find_exe("uv"), "sync", "--project", cpu.PROJECT, "--locked", "--no-build",
             "--no-python-downloads", "--python", sys.executable, "--link-mode", "copy"],
            cwd=ROOT, env=env, check=True,
        )
        return env_python(folder)
    check_platform()
    print("GPU:", probe_gpu(), flush=True)
    spec = GPU_SPECS.get(key, GPU_SPECS["lfm3"])
    py = ensure_model_env(spec)
    folder = local_path(ROOT, Path(".local/models") / profile["revision"])
    # Every runtime hashes the complete inventory before model loading. Avoid a second
    # full pass over cached weights. Only the named study profiles may auto-download.
    if not all((folder / name).is_file() for name in profile["files"]):
        if key not in GPU_SPECS:
            raise FileNotFoundError("Provision this extension checkpoint locally before launch")
        ensure_checkpoint(py, spec)
    return py


def launch(key, run_id, config):
    config = config.replace("\\", "/")
    check_args(key, run_id, config)
    approved = load_profile(local_path(ROOT, Path(config))).get("profiles")
    if not isinstance(approved, list) or key not in approved:
        raise ValueError("Model not approved by V7 config")
    with exclusive_model():
        profile = profile_for(key)
        verify_reference_inputs()
        ensure_pi_deps()
        py = provision(key, profile)
        with TemporaryDirectory(prefix="teohe-v7-") as tmp:
            command = [py, "-I", "-B", "-u", ROOT / "live/v7_server.py", key, run_id, config]
            return subprocess.run(command, cwd=ROOT, env=model_env(key, Path(tmp)),
                                  check=False).returncode


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("key")
    parser.add_argument("run_id")
    parser.add_argument("--config", required=True)
    args = parser.parse_args()
    raise SystemExit(launch(args.key, args.run_id, args.config))
