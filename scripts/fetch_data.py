"""Recover verified experiment inputs without rewriting existing data."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
from urllib.request import urlopen
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
REPOSITORY = "Aofsnorth/the-end-of-harness-engineering"
MANIFEST = "metadata/raw-sha256.json"
MAX_ZIP = 16 * 1024 * 1024
INPUT_NAME = re.compile(r"data/(?:raw|fresh|supplement|v6)/[a-z0-9-]+\.jsonl(?:\.sha256)?")


def _path(root, name):
    path = root
    for part in ("", *name.split("/")):
        path = path / part
        if path.is_symlink() or path.is_junction():
            raise ValueError(f"Refusing linked path: {name}")
    if path.exists() and (not path.is_file() or path.stat().st_nlink != 1):
        raise ValueError(f"Expected a single regular file: {name}")
    return path


def _unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate manifest key")
    return obj


def manifest(root):
    source = json.loads(_path(root, MANIFEST).read_text(encoding="utf8"), object_pairs_hook=_unique)
    if (source["source"] != "https://github.com/" + REPOSITORY
            or not re.fullmatch("[a-f0-9]{64}", source["revision"])):
        raise ValueError("Unexpected repository or revision")
    files = source["files"]
    if not isinstance(files, dict) or not files:
        raise ValueError("Empty inventory")
    for name, spec in files.items():
        if (not INPUT_NAME.fullmatch(name) or not isinstance(spec, dict)
                or not re.fullmatch("[a-f0-9]{64}", spec["sha256"])
                or type(spec["bytes"]) is not int or not 0 < spec["bytes"] <= MAX_ZIP):
            raise ValueError(f"Invalid manifest entry: {name}")
        log = name.removesuffix(".sha256")
        check = files.get(log + ".sha256")
        if log not in files or not check or check["bytes"] != 65 or (
                sha256((files[log]["sha256"] + "\n").encode()).hexdigest() != check["sha256"]):
            raise ValueError(f"Missing or inconsistent sidecar: {name}")
    return source


def _missing(root, files):
    missing = []
    for name, spec in files.items():
        path = _path(root, name)
        if not path.exists():
            missing.append(name)
        elif (path.stat().st_size != spec["bytes"]
              or sha256(path.read_bytes()).hexdigest() != spec["sha256"]):
            raise ValueError(f"Checksum mismatch: {name}. Preserve it separately before retrying.")
    return missing


def verified_inputs(root=ROOT):
    """Return verified, relative POSIX paths for packaging. Never fetch or chmod."""
    files = manifest(root)["files"]
    missing = _missing(root, files)
    if missing:
        raise FileNotFoundError(f"Missing {missing[0]}. Run the data fetch task first.")
    return tuple(files)


def _archive(root, revision, prefix, missing, offline):
    if (root / ".git").exists() and shutil.which("git"):
        result = subprocess.run(
            ["git", "--no-replace-objects", "archive", "--format=zip", "--prefix=" + prefix,
             revision, "--", *missing],
            cwd=root, capture_output=True, check=False,
            env=dict(os.environ, GIT_NO_LAZY_FETCH="1", GIT_TERMINAL_PROMPT="0"),
        )
        if result.returncode == 0:
            print("Using pinned Git objects", revision)
            return result.stdout
    if offline:
        raise FileNotFoundError("Missing data and pinned Git objects. Run once with network access.")
    url = f"https://codeload.github.com/{REPOSITORY}/zip/{revision}"
    print("Downloading", url, flush=True)
    with urlopen(url, timeout=120) as response:
        blob = response.read(MAX_ZIP + 1)
    if len(blob) > MAX_ZIP:
        raise ValueError("Archive exceeds size limit")
    return blob


def _members(blob, prefix, missing, files):
    # Never extract an archive tree. Read only named inputs and verify the whole
    # missing set before publishing any file.
    pending = {}
    with ZipFile(BytesIO(blob)) as archive:
        if len(archive.infolist()) != len(set(archive.namelist())):
            raise ValueError("Duplicate archive member")
        for name in missing:
            info = archive.getinfo(prefix + name)
            if stat.S_ISLNK(info.external_attr >> 16) or info.file_size != files[name]["bytes"]:
                raise ValueError(f"Invalid archive member: {name}")
            body = archive.read(info)
            if sha256(body).hexdigest() != files[name]["sha256"]:
                raise ValueError(f"Archive checksum mismatch: {name}")
            pending[name] = body
    return pending


def fetch(root=ROOT, *, offline=False):
    source = manifest(root)
    revision, files = source["revision"], source["files"]
    missing = _missing(root, files)
    if missing:
        prefix = REPOSITORY.split("/")[1] + "-" + revision + "/"
        blob = _archive(root, revision, prefix, missing, offline)
        for name, body in _members(blob, prefix, missing, files).items():
            path = _path(root, name)
            path.parent.mkdir(exist_ok=True, parents=True)
            with path.open("xb") as out:
                out.write(body)
    names = verified_inputs(root)
    for name in names:
        path = _path(root, name)
        mode = stat.S_IMODE(path.stat().st_mode)
        if mode & 0o222:
            path.chmod(mode & ~0o222)
    return names


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Allow local Git objects only.")
    parser.add_argument("--verify-only", action="store_true", help="No network or local changes.")
    args = parser.parse_args()
    inputs = verified_inputs() if args.verify_only else fetch(offline=args.offline)
    print(f"Verified {len(inputs)} experiment files and their SHA-256 digests.")
