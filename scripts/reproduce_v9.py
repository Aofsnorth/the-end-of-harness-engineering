"""Restore the archived V9 observations and rebuild the Quarto comparison without inference."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile

from audit_transfer import require
from audit_v7 import unique
from replica_setup import ROOT, local_path


def restore(root, archive=None):
    meta = json.loads((root / "metadata/v9-sha256.json").read_bytes(), object_pairs_hook=unique)
    runs = meta["runs"]
    require(meta["schema"] == "TEOHE-v9-archive-1" and
            meta["protocol"] == (root / "data/v9/study.sha256").read_text().strip() and
            len(runs) == 10 and
            re.fullmatch(r"TEOHE-V9-[0-9]{8}\.zip", meta["filename"]), "Invalid V9 archive metadata")
    specs = {}
    for r in runs:
        name = r["id"] + ".jsonl"
        require(re.fullmatch(r"v9-[a-f0-9-]{36}\.jsonl", name) and name not in specs and
                re.fullmatch(r"[a-f0-9]{64}", r["sha256"]) and 0 < r["bytes"] < 1_000_000,
                "Invalid V9 log metadata")
        specs[name] = (r["bytes"], r["sha256"])
        specs[name + ".sha256"] = (65, sha256((r["sha256"] + "\n").encode()).hexdigest())
    logs = local_path(root, Path("logs"))
    missing = {}
    for name, (size, digest) in specs.items():
        path = local_path(root, Path("logs", name))
        if path.exists():
            require(path.is_file() and path.stat().st_size == size and sha256(path.read_bytes()).hexdigest() == digest,
                    "Existing log differs: " + name)
        else:
            missing[name] = path
    if missing or archive is not None:
        source = archive or local_path(root, Path("reports", meta["filename"]))
        require(source.stat().st_size == meta["bytes"], "V9 archive size mismatch")
        blob = source.read_bytes()
        require(sha256(blob).hexdigest() == meta["sha256"], "V9 archive checksum mismatch")
        with ZipFile(BytesIO(blob)) as zipped:
            require(sorted(zipped.namelist()) == sorted([*specs, "hasil.html", "hasil.json"]),
                    "Unexpected V9 archive contents")
            pending = {}
            for name, (size, digest) in specs.items():
                require(zipped.getinfo(name).file_size == size, "Wrong archive entry size")
                body = zipped.read(name)
                require(sha256(body).hexdigest() == digest, "V9 log checksum mismatch")
                if name in missing:
                    pending[name] = body
        logs.mkdir(exist_ok=True)
        for name, data in pending.items():
            with missing[name].open("xb") as f:
                f.write(data)
    return [r["id"] for r in runs]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Path to the unchanged V9 evidence ZIP")
    ids = restore(ROOT, parser.parse_args().archive)
    subprocess.run([sys.executable, "scripts/report_v9.py", *ids], cwd=ROOT, check=True)
