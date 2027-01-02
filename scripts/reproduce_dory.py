"""Restore the four checksum-pinned Dory inputs, then audit, replay and render."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import stat
import subprocess
import sys
from zipfile import ZipFile

from audit_transfer import require
from audit_v7 import unique
from replica_setup import ROOT, local_path
from report_lang import add_argument


def inventory(root):
    meta = json.loads((root / "metadata/dory-sha256.json").read_bytes(), object_pairs_hook=unique)
    require(meta["schema"] == "TEOHE-dory-archive-1" and
            meta["protocol"] == (root / "data/dory/study.sha256").read_text().strip(), "Protocol mismatch")
    require([r["loops"] for r in meta["runs"]] == [1, 2, 3, 4], "Incomplete study")
    specs = {}
    for run in meta["runs"]:
        name = run["id"] + ".jsonl"
        require(re.fullmatch(r"dory-[a-f0-9-]{36}\.jsonl", name) and name not in specs and
                re.fullmatch(r"[a-f0-9]{64}", run["sha256"]) and 0 < run["bytes"] < 1_000_000,
                "Invalid Dory manifest")
        specs[name] = (run["bytes"], run["sha256"])
        specs[name + ".sha256"] = (65, sha256((run["sha256"] + "\n").encode()).hexdigest())
    return meta, specs


def verify(body, spec, name):
    require((len(body), sha256(body).hexdigest()) == spec, "Dory checksum mismatch for " + name)


def restore(root, archive=None):
    meta, specs = inventory(root)
    logs = local_path(root, Path("logs"))
    paths = {name: local_path(root, Path("logs", name)) for name in specs}
    missing = []
    for name, path in paths.items():
        if path.exists():
            require(path.is_file() and path.stat().st_nlink == 1, "Expected a regular file")
            verify(path.read_bytes(), specs[name], name)
        else:
            missing.append(name)
    if missing or archive is not None:
        source = archive or local_path(root, Path("reports", meta["filename"]))
        require(source.is_file(), f"Missing {source}. See docs/DORY.md for the archive.")
        blob = source.read_bytes()
        verify(blob, (meta["bytes"], meta["sha256"]), meta["filename"])
        with ZipFile(BytesIO(blob)) as zipped:
            require(sorted(zipped.namelist()) == sorted(specs), "Unexpected archive contents")
            pending = {}
            for name, spec in specs.items():
                require(zipped.getinfo(name).file_size == spec[0], "Wrong size for " + name)
                body = zipped.read(name)
                verify(body, spec, name)
                if name in missing:
                    pending[name] = body
        logs.mkdir(exist_ok=True)
        for name, body in pending.items():
            with paths[name].open("xb") as stream:
                stream.write(body)
    for path in paths.values():
        path.chmod(stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
    return [r["id"] for r in meta["runs"]]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Path to the unchanged Dory evidence ZIP")
    add_argument(parser)
    args = parser.parse_args()
    ids = restore(ROOT, args.archive)
    subprocess.run([sys.executable, "scripts/report_dory.py", "--lang", args.lang, *ids], cwd=ROOT, check=True)
