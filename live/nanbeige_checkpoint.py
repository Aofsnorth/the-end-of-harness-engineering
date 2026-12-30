"""Dedicated loader for one audited upstream revision. Never enable arbitrary Hub code."""
import argparse
from hashlib import file_digest, sha256
from importlib import import_module
from pathlib import Path
import sys
from types import ModuleType
from urllib.request import urlopen

from portable_runtime import MODELS, read_object

PROFILE = Path(__file__).resolve().parents[1] / "data/profiles/nanbeige.json"
DIGEST = "72e0bdf320f2fa647dd3a106d980131c88db4795d1c74fafa66ede16f06ccbce"


def pinned(path=PROFILE):
    text = path.read_text(encoding="utf8")
    if sha256(text.encode()).hexdigest() != DIGEST:
        raise ValueError("Unexpected Nanbeige profile")
    return read_object(text)


def checked(path, expected):
    if path.is_symlink() or path.is_junction() or not path.is_file():
        raise ValueError("Not a regular checkpoint file")
    with path.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != expected:
            raise ValueError("Digest mismatch for " + path.name)


def checkpoint(fetch=False, models=MODELS):
    profile = pinned()
    folder = models / profile["revision"]
    if any(p.is_symlink() or p.is_junction() for p in (models.parent, models, folder)):
        raise ValueError("Redirected checkpoint directory")
    if fetch:
        folder.mkdir(parents=True, exist_ok=True)
    for name, digest in profile["files"].items():
        path = folder / name
        if fetch and not path.exists():
            partial = path.with_suffix(path.suffix + ".partial")
            url = f"https://huggingface.co/{profile['model']}/resolve/{profile['revision']}/{name}"
            with urlopen(url, timeout=180) as response, partial.open("xb") as target:
                while block := response.read(1024 * 1024):
                    target.write(block)
            checked(partial, digest)
            partial.rename(path)
        else:
            checked(path, digest)
    if {p.name for p in folder.iterdir()} != set(profile["files"]):
        raise ValueError("Unexpected checkpoint inventory")
    return folder


def model_class(folder):
    # The relative import between the two upstream modules must stay local.
    # No __init__.py, cached bytecode or package outside this inventory is loaded.
    profile = pinned()
    if folder != MODELS / profile["revision"]:
        raise ValueError("Unexpected model location")
    for name in ("configuration_nanbeige.py", "modeling_nanbeige.py"):
        checked(folder / name, profile["files"][name])
    if (folder / "__pycache__").exists():
        raise ValueError("Unexpected cached module")
    package = "_teohe_pinned_nanbeige"
    if package in sys.modules:
        raise RuntimeError("Load once per process")
    module = ModuleType(package)
    module.__path__ = [str(folder)]
    sys.modules[package] = module
    previous = sys.dont_write_bytecode
    try:
        sys.dont_write_bytecode = True
        return import_module(package + ".modeling_nanbeige").NanbeigeForCausalLM
    finally:
        sys.dont_write_bytecode = previous


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetch", action="store_true")
    print("Verified revision", checkpoint(parser.parse_args().fetch).name)
