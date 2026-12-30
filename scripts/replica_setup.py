"""Provision the two isolated Windows V6 backends and verify each reuse."""

from hashlib import file_digest
from importlib.metadata import distributions
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

from audit_transfer import require

ROOT = Path(__file__).resolve().parents[1]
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
    },
    {
        "key": "nanbeige",
        "label": "Nanbeige4.3-3B",
        "env_dir": Path(".local/nan-infer"),
        "requirements": Path("live/requirements-nanbeige-win.txt"),
        "profile": Path("data/profiles/nanbeige.json"),
        "fetch_cmd": ("live/nanbeige_checkpoint.py", "--fetch"),
        "verify_cmd": ("live/nanbeige_checkpoint.py",),
    },
)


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


def local_path(root, relative):
    path = root
    for component in relative.parts:
        path /= component
        if path.is_symlink() or path.is_junction():
            raise ValueError(f"Redirected installation path: {path}")
    return path


def check_sol_checkout(root=ROOT):
    sol_dir = local_path(root, SOL_DIR_REL)
    entry = local_path(root, SOL_ENTRY_REL)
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


def reference_header(spec, root):
    # The orchestrator verifies the catalog and archive digests before setup.
    with (root / "data/v6" / (spec["key"] + ".jsonl")).open(encoding="utf8") as stream:
        return json.loads(stream.readline())


def validate_pi(root=ROOT):
    cli = local_path(root, PI_CLI_REL)
    descriptor = cli.parents[2] / "package.json"
    if not cli.is_file() or not descriptor.is_file():
        raise RuntimeError("Incomplete Pi installation. Move live/pi/node_modules aside and rerun.")
    package = json.loads(descriptor.read_text(encoding="utf8"))
    with cli.open("rb") as handle:
        bundle = file_digest(handle, "sha256").hexdigest()
    for spec in MODELS:
        expected = reference_header(spec, root)["pi"]
        if (package.get("name") != "@earendil-works/pi-coding-agent"
                or package.get("version") != expected["version"] or bundle != expected["bundle"]):
            raise RuntimeError("Pi version or bundle SHA-256 differs from the V6 reference. "
                               "Move live/pi/node_modules aside and rerun.")


def ensure_pi_deps(skip_install=False, root=ROOT):
    modules = local_path(root, Path("live/pi/node_modules"))
    if not modules.exists():
        if skip_install:
            raise RuntimeError(f"Missing {PI_CLI_REL} (re-run without --skip-install)")
        run_step([find_exe("npm"), "ci", "--prefix", root / "live/pi", "--ignore-scripts",
                  "--no-fund", "--no-audit"], cwd=root)
    validate_pi(root)
    print("Verified local Pi version and bundle SHA-256", flush=True)


def package_name(name):
    return re.sub(r"[-_.]+", "-", name).lower()


def requirements(spec, root):
    pins = {}
    for line in (root / spec["requirements"]).read_text(encoding="utf8").splitlines():
        match = re.fullmatch(r"([a-zA-Z0-9_.-]+)==([a-zA-Z0-9.+-]+)", line)
        if not match or package_name(match[1]) in pins:
            raise ValueError(f"Expected unique exact dependency pins in {spec['requirements']}")
        pins[package_name(match[1])] = match[2]
    engine = reference_header(spec, root)["engine"]
    for name in ("torch", "transformers", "bitsandbytes"):
        if name in engine and pins.get(name) != engine[name]:
            raise ValueError(f"Pin for {name} disagrees with the V6 archive")
    require(engine["python"] == INFER_PYTHON_VERSION, "Python pin disagrees with the V6 archive")
    return pins


def installed_packages(folder):
    packages = {}
    for dist in distributions(path=[str(folder)]):
        name = package_name(dist.metadata["Name"])
        require(name not in packages, f"Duplicate distribution: {name}")
        packages[name] = dist.version
    return packages


def validate_backend(spec, root=ROOT):
    """Check an installation without importing its GPU libraries or altering its packages."""
    folder = local_path(root, spec["env_dir"])
    py = local_path(root, env_python(spec["env_dir"], root).relative_to(root))
    guidance = f"Move {spec['env_dir']} aside and rerun without --skip-install."
    cfg = folder / "pyvenv.cfg"
    if not py.is_file() or not cfg.is_file():
        raise RuntimeError(f"Incomplete Python environment. {guidance}")
    if not re.search(r"(?mi)^include-system-site-packages\s*=\s*false\s*$",
                     cfg.read_text(encoding="utf8")):
        raise RuntimeError(f"System site packages must be disabled. {guidance}")
    version = run_step([py, "-I", "-S", "-B", "-c", "import platform;print(platform.python_version())"],
                       capture=True, cwd=root).stdout.strip()
    if version != INFER_PYTHON_VERSION:
        raise RuntimeError(f"Expected Python {INFER_PYTHON_VERSION}, got {version}. {guidance}")
    pins = requirements(spec, root)
    actual = installed_packages(local_path(root, spec["env_dir"] / "Lib/site-packages"))
    changed = sorted(k for k in pins.keys() | actual.keys() if pins.get(k) != actual.get(k))
    if changed:
        raise RuntimeError(f"Package mismatch in {folder}: {', '.join(changed)}. {guidance}")
    run_step([find_exe("uv"), "pip", "check", "--offline", "--no-cache", "--python", py],
             cwd=root, capture=True)
    return py


def ensure_model_env(spec, skip_install=False, root=ROOT):
    folder = local_path(root, spec["env_dir"])
    if not folder.exists():
        if skip_install:
            raise RuntimeError(f"Missing {folder} (re-run without --skip-install)")
        pins = requirements(spec, root)
        uv = find_exe("uv")
        py = env_python(spec["env_dir"], root)
        run_step([uv, "venv", folder, "--python", INFER_PYTHON_VERSION], cwd=root)
        # Lock files list every transitive dependency. Resolve only torch on the CUDA index.
        base = [uv, "pip", "install", "--python", py, "--only-binary", ":all:", "--no-deps"]
        run_step([*base, "--index-url", PYTORCH_CU128_INDEX, "torch==" + pins.pop("torch")],
                 cwd=root)
        run_step([*base, "--index-url", "https://pypi.org/simple",
                  *(f"{k}=={v}" for k, v in pins.items())], cwd=root)
    return validate_backend(spec, root)


def ensure_checkpoint(py, spec, skip_fetch=False, root=ROOT):
    profile = json.loads((root / spec["profile"]).read_text(encoding="utf8"))
    plan = json.loads((root / "data/v6/plan.json").read_text(encoding="utf8"))
    require(profile == plan["profiles"][spec["key"]], "Model profile differs from the V6 plan")
    folder = local_path(root, Path(".local/models") / profile["revision"])
    if any(folder.glob("*.partial")):
        raise RuntimeError(f"Incomplete checkpoint in {folder}. After checking no download is "
                           "running, move the .partial file outside this directory and rerun.")
    cmd = [py, *spec["verify_cmd"]] if skip_fetch else [py, *spec["fetch_cmd"]]
    run_step(cmd, cwd=root)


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
