"""V9 archive restore tests. No study logs, models or API keys are needed."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from reproduce_v9 import restore

ROOT = Path(__file__).resolve().parents[1]


class V9ArchiveTests(unittest.TestCase):
    def test_live_restore_brings_back_all_controls_before_analysis(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data/v9").mkdir(parents=True)
            (root / "metadata").mkdir()
            for name in ("study.sha256", "dory.sha256", "study.json"):
                (root / "data/v9" / name).write_bytes((ROOT / "data/v9" / name).read_bytes())
            cfg = json.loads((root / "data/v9/study.json").read_bytes())
            bundle = root / "TEOHE-V9-Live-20270102.zip"
            runs, controls = [], []
            with ZipFile(bundle, "w") as archive:
                for group, names in [(runs, ["v9-" + str(i) * 36 for i in range(10)]),
                                     (controls, list(cfg["baselines"].values()))]:
                    for name in names:
                        body = name.encode()
                        digest = sha256(body).hexdigest()
                        archive.writestr(name + ".jsonl", body)
                        archive.writestr(name + ".jsonl.sha256", digest + "\n")
                        group.append(dict(id=name, bytes=len(body), sha256=digest))
                archive.writestr("hasil.html", "test")
                archive.writestr("hasil.json", "{}")
            meta = dict(schema="TEOHE-v9-live-archive-1", filename=bundle.name, runs=runs, controls=controls,
                        bytes=bundle.stat().st_size, sha256=sha256(bundle.read_bytes()).hexdigest(),
                        protocol=(root / "data/v9/study.sha256").read_text().strip(),
                        doryProtocol=(root / "data/v9/dory.sha256").read_text().strip())
            manifest = root / "metadata/v9-live-sha256.json"
            manifest.write_text(json.dumps(meta))
            self.assertEqual(restore(root, bundle, live=True), [r["id"] for r in runs])
            self.assertEqual(len(list((root / "logs").glob("*.jsonl"))), 17)
            controls.pop()
            manifest.write_text(json.dumps(meta))
            with self.assertRaisesRegex(ValueError, "control set"):
                restore(root, live=True)

    def test_restore_only_verified_missing_logs(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data/v9").mkdir(parents=True)
            (root / "data/v9/study.sha256").write_text("a" * 64)
            (root / "metadata").mkdir()
            bundle = root / "TEOHE-V9-20270102.zip"
            runs = []
            with ZipFile(bundle, "w") as archive:
                for i in range(10):
                    name = "v9-" + str(i) * 36
                    body = str(i).encode()
                    digest = sha256(body).hexdigest()
                    archive.writestr(name + ".jsonl", body)
                    archive.writestr(name + ".jsonl.sha256", digest + "\n")
                    runs.append(dict(id=name, bytes=len(body), sha256=digest))
                archive.writestr("hasil.html", "test")
                archive.writestr("hasil.json", "{}")
            meta = dict(schema="TEOHE-v9-archive-1", protocol="a" * 64, filename=bundle.name,
                        bytes=bundle.stat().st_size, sha256=sha256(bundle.read_bytes()).hexdigest(), runs=runs)
            (root / "metadata/v9-sha256.json").write_text(json.dumps(meta))
            bad = root / "bad.zip"
            bad.write_bytes(bundle.read_bytes()[:-1] + b"!")
            with self.assertRaisesRegex(ValueError, "checksum"):
                restore(root, bad)
            self.assertFalse((root / "logs").exists())
            ids = restore(root, bundle)
            self.assertEqual(len(ids), 10)
            self.assertEqual(restore(root), ids)
            path = root / "logs" / (ids[0] + ".jsonl")
            path.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Existing log differs"):
                restore(root, bundle)
            self.assertEqual(path.read_bytes(), b"changed")

    def test_metadata_must_match_locked_protocol_and_run_count(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data/v9").mkdir(parents=True)
            (root / "data/v9/study.sha256").write_text("a" * 64)
            (root / "metadata").mkdir()
            meta = dict(schema="TEOHE-v9-archive-1", protocol="b" * 64, filename="TEOHE-V9-20270102.zip", runs=[])
            (root / "metadata/v9-sha256.json").write_text(json.dumps(meta))
            with self.assertRaisesRegex(ValueError, "archive metadata"):
                restore(root)

    @unittest.skipUnless((ROOT / "reports/TEOHE-V9-20270102.zip").is_file(), "local companion archive")
    def test_metadata_manifest_matches_local_companion_archive(self):
        meta = json.loads((ROOT / "metadata/v9-sha256.json").read_bytes())
        blob = (ROOT / "reports" / meta["filename"]).read_bytes()
        self.assertEqual(len(blob), meta["bytes"])
        self.assertEqual(sha256(blob).hexdigest(), meta["sha256"])
        self.assertEqual(meta["protocol"], (ROOT / "data/v9/study.sha256").read_text().strip())
        with ZipFile(ROOT / "reports" / meta["filename"]) as archive:
            for run in meta["runs"]:
                name = run["id"] + ".jsonl"
                body = archive.read(name)
                self.assertEqual(len(body), run["bytes"])
                self.assertEqual(sha256(body).hexdigest(), run["sha256"])
                self.assertEqual(archive.read(name + ".sha256").decode().strip(), run["sha256"])


if __name__ == "__main__":
    unittest.main()
