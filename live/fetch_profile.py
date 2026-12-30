"""Fetch only the exact non-executable files explicitly pinned in a model profile."""
import argparse
import hashlib
from pathlib import Path
import urllib.request

from portable_runtime import MODELS, load_profile, validate_profile, verify_checkpoint


def fetch(path):
    profile = load_profile(path)
    validate_profile(profile)
    folder = MODELS / profile["revision"]
    if any(p.is_symlink() or p.is_junction() for p in (MODELS.parent, MODELS, folder)):
        raise ValueError("Unexpected model directory")
    folder.mkdir(parents=True, exist_ok=True)
    base = f"https://huggingface.co/{profile['model']}/resolve/{profile['revision']}"
    for name, expected in profile["files"].items():
        target = folder / name
        if target.exists():
            continue
        pending = target.with_suffix(target.suffix + ".partial")
        digest = hashlib.sha256()
        with urllib.request.urlopen(f"{base}/{name}", timeout=120) as response:
            with pending.open("xb") as out:
                while block := response.read(1024 * 1024):
                    digest.update(block)
                    out.write(block)
        if digest.hexdigest() != expected:
            raise ValueError(f"Digest mismatch for {name}")
        pending.rename(target)
        print(name, "download verified", flush=True)
    verify_checkpoint(profile)
    print(profile["model"], "checkpoint verified")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("profile", type=Path)
    fetch(parser.parse_args().profile)
